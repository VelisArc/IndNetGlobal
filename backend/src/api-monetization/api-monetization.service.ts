import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
  forwardRef,
  Inject,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In, LessThanOrEqual, MoreThanOrEqual } from 'typeorm';
import * as crypto from 'crypto';

import {
  ApiProduct,
  ApiPlan,
  ApiSubscription,
  ApiKey,
  UsageRecord,
  UsageAggregationRecord,
  Invoice,
  DeveloperPortalConfig,
} from './entities';
import {
  ApiProductStatus,
  ApiPlanType,
  ApiSubscriptionStatus,
  ApiKeyStatus,
} from './api-monetization-enums';
import {
  CreateApiProductDto,
  ApiProductQuery,
  CreateApiPlanDto,
  SubscribeDto,
  CreateApiKeyDto,
  VerifyApiKeyDto,
  RecordUsageDto,
  UsageQuery,
  CreateInvoiceDto,
  PayInvoiceDto,
  DeveloperPortalConfigDto,
  ApiProductView,
  ApiPlanView,
  ApiSubscriptionView,
  ApiKeyView,
  UsageRecordView,
  UsageSummary,
  InvoiceView,
  MonetizationSummary,
} from './dto/api-monetization.dto';
import { Organization } from '../iam/entities/organization.entity';
import { User } from '../iam/entities/user.entity';
import { AuditService } from '../audit/audit.service';
import { ActivityService } from '../activity/activity.service';
import { DomainEventsService } from '../events/domain-events.service';
import { NotificationsService } from '../notifications/services/notification.service';

@Injectable()
export class ApiMonetizationService {
  private readonly logger = new Logger(ApiMonetizationService.name);

  constructor(
    @InjectRepository(ApiProduct)
    private readonly productRepo: Repository<ApiProduct>,
    @InjectRepository(ApiPlan)
    private readonly planRepo: Repository<ApiPlan>,
    @InjectRepository(ApiSubscription)
    private readonly subscriptionRepo: Repository<ApiSubscription>,
    @InjectRepository(ApiKey)
    private readonly apiKeyRepo: Repository<ApiKey>,
    @InjectRepository(UsageRecord)
    private readonly usageRepo: Repository<UsageRecord>,
    @InjectRepository(UsageAggregationRecord)
    private readonly aggRepo: Repository<UsageAggregationRecord>,
    @InjectRepository(Invoice)
    private readonly invoiceRepo: Repository<Invoice>,
    @InjectRepository(DeveloperPortalConfig)
    private readonly portalConfigRepo: Repository<DeveloperPortalConfig>,
    @InjectRepository(Organization)
    private readonly orgRepo: Repository<Organization>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    private readonly auditService: AuditService,
    private readonly activityService: ActivityService,
    private readonly domainEventsService: DomainEventsService,
    @Inject(forwardRef(() => NotificationsService))
    private readonly notificationService: NotificationsService,
  ) {}

  // ==================== PRODUCTS ====================

  async createProduct(organizationId: string, dto: CreateApiProductDto, actorId?: string): Promise<ApiProductView> {
    const product = this.productRepo.create({
      organization_id: organizationId,
      name: dto.name,
      description: dto.description ?? '',
      status: ApiProductStatus.DRAFT,
      version: dto.version ?? '1.0.0',
      base_path: dto.base_path,
      specs: dto.specs ?? {},
      tags: dto.tags ?? [],
      is_public: dto.is_public ?? false,
    });
    const saved = await this.productRepo.save(product);
    this.logActivity(organizationId, actorId, 'api_product.created', `API product created: ${dto.name}`, saved.id);
    return this.toProductView(saved);
  }

  async listProducts(organizationId: string, query: ApiProductQuery = {}): Promise<{ data: ApiProductView[]; total: number; page: number; limit: number }> {
    const { status, is_public, search, page = 1, limit = 50 } = query;
    const qb = this.productRepo.createQueryBuilder('p').where('p.organization_id = :organizationId', { organizationId });
    if (status && status !== 'all') qb.andWhere('p.status = :status', { status });
    if (is_public !== undefined) qb.andWhere('p.is_public = :isPublic', { isPublic: is_public });
    if (search) qb.andWhere('(p.name ILIKE :search OR p.base_path ILIKE :search)', { search: `%${search}%` });

    const total = await qb.getCount();
    qb.orderBy('p.created_at', 'DESC').skip((page - 1) * limit).take(limit);
    const rows = await qb.getMany();
    return { data: rows.map((r) => this.toProductView(r)), total, page, limit };
  }

  async publishProduct(productId: string, organizationId: string, actorId?: string): Promise<ApiProductView> {
    const product = await this.productRepo.findOneBy({ id: productId, organization_id: organizationId });
    if (!product) throw new NotFoundException('API product not found');
    product.status = ApiProductStatus.PUBLISHED;
    const saved = await this.productRepo.save(product);
    this.logActivity(organizationId, actorId, 'api_product.published', `API product published: ${product.name}`, saved.id);
    return this.toProductView(saved);
  }

  // ==================== PLANS ====================

  async createPlan(organizationId: string, dto: CreateApiPlanDto, actorId?: string): Promise<ApiPlanView> {
    const product = await this.productRepo.findOneBy({ id: dto.product_id, organization_id: organizationId });
    if (!product) throw new NotFoundException('API product not found');

    const plan = this.planRepo.create({
      product_id: dto.product_id,
      organization_id: organizationId,
      name: dto.name,
      type: dto.type,
      price: dto.price,
      currency: dto.currency ?? 'USD',
      billing_interval: dto.billing_interval ?? 'month',
      rate_limit_per_minute: dto.rate_limit_per_minute ?? 60,
      rate_limit_per_day: dto.rate_limit_per_day ?? 1000,
      quota_per_month: dto.quota_per_month ?? 10000,
      features: dto.features ?? {},
      is_active: true,
    });
    const saved = await this.planRepo.save(plan);
    this.logActivity(organizationId, actorId, 'api_plan.created', `API plan created: ${dto.name}`, saved.id);
    return this.toPlanView(saved);
  }

  async listPlans(productId?: string, organizationId?: string): Promise<ApiPlanView[]> {
    const qb = this.planRepo.createQueryBuilder('p').where('p.is_active = :isActive', { isActive: true });
    if (productId) qb.andWhere('p.product_id = :productId', { productId });
    if (organizationId) qb.andWhere('p.organization_id = :organizationId', { organizationId });
    const rows = await qb.getMany();
    return rows.map((r) => this.toPlanView(r));
  }

  // ==================== SUBSCRIPTIONS ====================

  async subscribe(organizationId: string, dto: SubscribeDto, actorId?: string): Promise<ApiSubscriptionView> {
    const plan = await this.planRepo.findOneBy({ id: dto.plan_id });
    if (!plan) throw new NotFoundException('Plan not found');

    const subscription = this.subscriptionRepo.create({
      product_id: dto.product_id,
      plan_id: dto.plan_id,
      organization_id: organizationId,
      consumer_organization_id: dto.consumer_organization_id,
      status: ApiSubscriptionStatus.ACTIVE,
      started_at: new Date(),
    });
    const saved = await this.subscriptionRepo.save(subscription);
    this.logActivity(organizationId, actorId, 'api_subscription.created', `Subscribed to product ${dto.product_id}`, saved.id);
    return this.toSubscriptionView(saved);
  }

  async listSubscriptions(organizationId: string): Promise<ApiSubscriptionView[]> {
    const rows = await this.subscriptionRepo.find({
      where: { organization_id: organizationId },
      order: { created_at: 'DESC' },
    });
    return rows.map((r) => this.toSubscriptionView(r));
  }

  // ==================== API KEYS ====================

  async createApiKey(organizationId: string, dto: CreateApiKeyDto, actorId?: string): Promise<ApiKeyView> {
    const subscription = await this.subscriptionRepo.findOneBy({ id: dto.subscription_id, organization_id: organizationId });
    if (!subscription) throw new NotFoundException('Subscription not found');

    const rawKey = `sk_${crypto.randomBytes(24).toString('hex')}`;
    const keyPrefix = rawKey.substring(0, 8);
    const keyHash = crypto.createHash('sha256').update(rawKey).digest('hex');

    const apiKey = this.apiKeyRepo.create({
      subscription_id: dto.subscription_id,
      organization_id: organizationId,
      name: dto.name,
      key_hash: keyHash,
      key_prefix: keyPrefix,
      scopes: dto.scopes ?? [],
      status: ApiKeyStatus.ACTIVE,
      rate_limit_per_minute: dto.rate_limit_per_minute ?? 60,
      expires_at: dto.expires_at ? new Date(dto.expires_at) : undefined,
    });
    const saved = await this.apiKeyRepo.save(apiKey);
    this.logActivity(organizationId, actorId, 'api_key.created', `API key created: ${dto.name}`, saved.id);

    // Return the raw key only once
    return { ...this.toApiKeyView(saved), _rawKey: rawKey };
  }

  async verifyApiKey(dto: VerifyApiKeyDto): Promise<{ valid: boolean; key?: ApiKeyView; organization_id?: string }> {
    const keyHash = crypto.createHash('sha256').update(dto.key).digest('hex');
    const prefix = dto.key.substring(0, 8);
    const key = await this.apiKeyRepo.findOneBy({ key_prefix: prefix, status: ApiKeyStatus.ACTIVE });
    if (!key || key.key_hash !== keyHash) return { valid: false };

    if (key.expires_at && key.expires_at < new Date()) {
      key.status = ApiKeyStatus.EXPIRED;
      await this.apiKeyRepo.save(key);
      return { valid: false };
    }

    key.last_used_at = new Date();
    await this.apiKeyRepo.save(key);
    return { valid: true, key: this.toApiKeyView(key), organization_id: key.organization_id };
  }

  async listApiKeys(subscriptionId: string, organizationId: string): Promise<ApiKeyView[]> {
    const rows = await this.apiKeyRepo.find({
      where: { subscription_id: subscriptionId, organization_id: organizationId },
      order: { created_at: 'DESC' },
    });
    return rows.map((r) => this.toApiKeyView(r));
  }

  async revokeApiKey(keyId: string, organizationId: string): Promise<ApiKeyView> {
    const key = await this.apiKeyRepo.findOneBy({ id: keyId, organization_id: organizationId });
    if (!key) throw new NotFoundException('API key not found');
    key.status = ApiKeyStatus.REVOKED;
    return this.apiKeyRepo.save(key).then((r) => this.toApiKeyView(r));
  }

  // ==================== USAGE ====================

  async recordUsage(dto: RecordUsageDto): Promise<void> {
    const record = this.usageRepo.create({
      subscription_id: dto.subscription_id,
      organization_id: dto.subscription_id ? (await this.subscriptionRepo.findOneBy({ id: dto.subscription_id }))?.organization_id : '',
      endpoint: dto.endpoint,
      method: dto.method,
      response_status: dto.response_status,
      request_size: dto.request_size ?? 0,
      response_size: dto.response_size ?? 0,
      duration_ms: dto.duration_ms ?? 0,
    });
    await this.usageRepo.save(record).catch(() => undefined);
  }

  async listUsage(organizationId: string, query: UsageQuery = {}): Promise<{ data: UsageRecordView[]; total: number }> {
    const { subscription_id, endpoint, from, to, page = 1, limit = 50 } = query;
    const qb = this.usageRepo.createQueryBuilder('u').where('u.organization_id = :organizationId', { organizationId });
    if (subscription_id) qb.andWhere('u.subscription_id = :subscriptionId', { subscriptionId: subscription_id });
    if (endpoint) qb.andWhere('u.endpoint = :endpoint', { endpoint });
    if (from) qb.andWhere('u.timestamp >= :from', { from: new Date(from) });
    if (to) qb.andWhere('u.timestamp <= :to', { to: new Date(to) });

    const [rows, total] = await qb.orderBy('u.timestamp', 'DESC').skip((page - 1) * limit).take(limit).getManyAndCount();
    return { data: rows.map((r) => this.toUsageRecordView(r)), total };
  }

  async getUsageSummary(organizationId: string, subscription_id?: string): Promise<UsageSummary> {
    const qb = this.usageRepo.createQueryBuilder('u').where('u.organization_id = :organizationId', { organizationId });
    if (subscription_id) qb.andWhere('u.subscription_id = :subscriptionId', { subscriptionId: subscription_id });
    const rows = await qb.getMany();

    const byEndpoint: Record<string, { calls: number; errors: number }> = {};
    const byStatus: Record<number, number> = {};
    let totalCalls = 0;
    let totalErrors = 0;

    for (const r of rows) {
      totalCalls += 1;
      if (r.response_status >= 400) totalErrors += 1;
      byStatus[r.response_status] = (byStatus[r.response_status] ?? 0) + 1;
      const ep = byEndpoint[r.endpoint] || { calls: 0, errors: 0 };
      ep.calls += 1;
      if (r.response_status >= 400) ep.errors += 1;
      byEndpoint[r.endpoint] = ep;
    }

    return { total_calls: totalCalls, total_errors: totalErrors, by_endpoint: byEndpoint, by_status: byStatus };
  }

  // ==================== INVOICES ====================

  async createInvoice(organizationId: string, dto: CreateInvoiceDto, actorId?: string): Promise<InvoiceView> {
    const invoice = this.invoiceRepo.create({
      subscription_id: dto.subscription_id,
      organization_id: organizationId,
      amount: dto.amount,
      currency: dto.currency ?? 'USD',
      status: 'draft',
      due_date: new Date(dto.due_date),
    });
    const saved = await this.invoiceRepo.save(invoice);
    this.logActivity(organizationId, actorId, 'api_invoice.created', `Invoice created: ${dto.amount} ${dto.currency ?? 'USD'}`, saved.id);
    return this.toInvoiceView(saved);
  }

  async listInvoices(organizationId: string): Promise<InvoiceView[]> {
    const rows = await this.invoiceRepo.find({ where: { organization_id: organizationId }, order: { created_at: 'DESC' } });
    return rows.map((r) => this.toInvoiceView(r));
  }

  async payInvoice(invoiceId: string, organizationId: string, dto: PayInvoiceDto): Promise<InvoiceView> {
    const invoice = await this.invoiceRepo.findOneBy({ id: invoiceId, organization_id: organizationId });
    if (!invoice) throw new NotFoundException('Invoice not found');
    invoice.status = 'paid';
    invoice.paid_at = dto.paid_at ? new Date(dto.paid_at) : new Date();
    return this.invoiceRepo.save(invoice).then((r) => this.toInvoiceView(r));
  }

  // ==================== DEVELOPER PORTAL ====================

  async getPortalConfig(organizationId: string): Promise<DeveloperPortalConfig> {
    let config = await this.portalConfigRepo.findOneBy({ organization_id: organizationId });
    if (!config) {
      config = this.portalConfigRepo.create({
        organization_id: organizationId,
        portal_name: 'Developer Portal',
        theme: {},
        domains: [],
        is_enabled: true,
      });
      config = await this.portalConfigRepo.save(config);
    }
    return config;
  }

  async updatePortalConfig(organizationId: string, dto: DeveloperPortalConfigDto): Promise<DeveloperPortalConfig> {
    let config = await this.portalConfigRepo.findOneBy({ organization_id: organizationId });
    if (!config) {
      config = this.portalConfigRepo.create({ organization_id: organization_id, portal_name: 'Developer Portal', is_enabled: true });
    }
    if (dto.portal_name !== undefined) config.portal_name = dto.portal_name;
    if (dto.theme !== undefined) config.theme = dto.theme;
    if (dto.domains !== undefined) config.domains = dto.domains;
    if (dto.is_enabled !== undefined) config.is_enabled = dto.is_enabled;
    return this.portalConfigRepo.save(config);
  }

  // ==================== SUMMARY ====================

  async getMonetizationSummary(organizationId: string): Promise<MonetizationSummary> {
    const products = await this.productRepo.find({ where: { organization_id: organizationId } });
    const plans = await this.planRepo.find({ where: { organization_id: organizationId } });
    const subscriptions = await this.subscriptionRepo.find({ where: { organization_id: organizationId } });
    const apiKeys = await this.apiKeyRepo.find({ where: { organization_id: organizationId } });
    const invoices = await this.invoiceRepo.find({ where: { organization_id: organizationId } });

    const usage = await this.getUsageSummary(organizationId);
    const totalRevenue = invoices.reduce((a, b) => a + Number(b.amount || 0), 0);

    return {
      total_products: products.length,
      total_plans: plans.length,
      total_subscriptions: subscriptions.length,
      total_api_keys: apiKeys.length,
      total_calls: usage.total_calls,
      total_revenue: totalRevenue,
      active_subscriptions: subscriptions.filter((s) => s.status === ApiSubscriptionStatus.ACTIVE).length,
    };
  }

  // ==================== MAPPERS ====================

  private toProductView(p: ApiProduct): ApiProductView {
    return {
      id: p.id,
      name: p.name,
      description: p.description,
      status: p.status,
      version: p.version,
      base_path: p.base_path,
      specs: p.specs || {},
      tags: p.tags || [],
      is_public: p.is_public,
      created_at: p.created_at,
      updated_at: p.updated_at,
    };
  }

  private toPlanView(p: ApiPlan): ApiPlanView {
    return {
      id: p.id,
      product_id: p.product_id,
      name: p.name,
      type: p.type,
      price: Number(p.price),
      currency: p.currency,
      billing_interval: p.billing_interval,
      rate_limit_per_minute: p.rate_limit_per_minute,
      rate_limit_per_day: p.rate_limit_per_day,
      quota_per_month: p.quota_per_month,
      features: p.features || {},
      is_active: p.is_active,
      created_at: p.created_at,
    };
  }

  private toSubscriptionView(s: ApiSubscription): ApiSubscriptionView {
    return {
      id: s.id,
      product_id: s.product_id,
      plan_id: s.plan_id,
      consumer_organization_id: s.consumer_organization_id,
      status: s.status,
      api_key_id: s.api_key_id,
      started_at: s.started_at,
      expires_at: s.expires_at,
      created_at: s.created_at,
    };
  }

  private toApiKeyView(k: ApiKey): ApiKeyView {
    return {
      id: k.id,
      subscription_id: k.subscription_id,
      name: k.name,
      key_prefix: k.key_prefix,
      scopes: k.scopes || [],
      status: k.status,
      rate_limit_per_minute: k.rate_limit_per_minute,
      expires_at: k.expires_at,
      last_used_at: k.last_used_at,
      created_at: k.created_at,
    };
  }

  private toUsageRecordView(u: UsageRecord): UsageRecordView {
    return {
      id: u.id,
      subscription_id: u.subscription_id,
      endpoint: u.endpoint,
      method: u.method,
      response_status: u.response_status,
      duration_ms: u.duration_ms,
      timestamp: u.timestamp,
    };
  }

  private toInvoiceView(i: Invoice): InvoiceView {
    return {
      id: i.id,
      subscription_id: i.subscription_id,
      amount: Number(i.amount),
      currency: i.currency,
      status: i.status,
      due_date: i.due_date,
      paid_at: i.paid_at,
      created_at: i.created_at,
    };
  }

  private logActivity(organizationId: string, userId: string | undefined, action: string, description: string, resourceId: string): void {
    this.activityService?.record?.({
      organization_id: organizationId,
      actor_user_id: userId,
      action,
      description,
      resource_type: 'api_product',
      resource_id: resourceId,
      metadata: { module: 'api-monetization' },
    } as any);
  }
}
