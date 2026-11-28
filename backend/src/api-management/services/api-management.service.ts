import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In, Between, IsNull, Not } from 'typeorm';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { ApiProduct } from '../entities/api-product.entity';
import { ApiSubscription } from '../entities/api-subscription.entity';
import { ApiKey } from '../entities/api-key.entity';
import { ApiUsage } from '../entities/api-usage.entity';
import { ApiDocumentation } from '../entities/api-documentation.entity';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { ApiProductStatus, ApiProductVisibility, ApiProductType } from '../entities/api-product.entity';
import { ApiSubscriptionStatus, ApiSubscriptionPlan } from '../entities/api-subscription.entity';
import { ApiKeyStatus, ApiKeyType } from '../entities/api-key.entity';
import { ApiUsageStatus } from '../entities/api-usage.entity';
import { ApiDocumentationType, ApiDocumentationStatus } from '../entities/api-documentation.entity';
import * as crypto from 'crypto';

export interface ProductFilters {
  status?: ApiProductStatus[];
  visibility?: ApiProductVisibility[];
  type?: ApiProductType[];
  search?: string;
  page?: number;
  limit?: number;
}

export interface SubscriptionFilters {
  api_product_id?: string;
  status?: ApiSubscriptionStatus[];
  plan?: ApiSubscriptionPlan[];
  subscriber_id?: string;
  page?: number;
  limit?: number;
}

export interface KeyFilters {
  api_product_id?: string;
  subscription_id?: string;
  status?: ApiKeyStatus[];
  type?: ApiKeyType[];
  page?: number;
  limit?: number;
}

export interface UsageFilters {
  api_product_id?: string;
  api_subscription_id?: string;
  api_key_id?: string;
  status?: ApiUsageStatus[];
  method?: string[];
  path?: string;
  timestamp_after?: Date;
  timestamp_before?: Date;
  page?: number;
  limit?: number;
}

@Injectable()
export class ApiManagementService {
  private readonly logger = new Logger(ApiManagementService.name);

  constructor(
    @InjectRepository(ApiProduct)
    private readonly apiProductRepo: Repository<ApiProduct>,
    @InjectRepository(ApiSubscription)
    private readonly apiSubscriptionRepo: Repository<ApiSubscription>,
    @InjectRepository(ApiKey)
    private readonly apiKeyRepo: Repository<ApiKey>,
    @InjectRepository(ApiUsage)
    private readonly apiUsageRepo: Repository<ApiUsage>,
    @InjectRepository(ApiDocumentation)
    private readonly apiDocumentationRepo: Repository<ApiDocumentation>,
    @InjectRepository(Organization)
    private readonly orgRepo: Repository<Organization>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  // ==================== API Product Management ====================

  async createApiProduct(
    organizationId: string,
    data: {
      name: string;
      display_name?: string;
      description?: string;
      long_description?: string;
      type?: ApiProductType;
      visibility?: ApiProductVisibility;
      base_url?: string;
      servers?: ApiProduct['servers'];
      security_schemes?: ApiProduct['security_schemes'];
      tags?: ApiProduct['tags'];
      contact?: ApiProduct['contact'];
      license?: ApiProduct['license'];
      terms_of_service?: string;
      pricing?: ApiProduct['pricing'];
      rate_limits?: ApiProduct['rate_limits'];
      quotas?: ApiProduct['quotas'];
      features?: string[];
      categories?: string[];
      owner_id?: string;
      team_member_ids?: string[];
      metadata?: Record<string, any>;
    },
  ): Promise<ApiProduct> {
    const org = await this.orgRepo.findOneBy({ id: organizationId });
    if (!org) throw new Error('Organization not found');

    // Generate slug
    const slug = data.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');

    const existing = await this.apiProductRepo.findOne({
      where: { organization_id: organizationId, slug },
    });
    if (existing) throw new Error(`API product with name '${data.name}' already exists`);

    const product = this.apiProductRepo.create({
      organization_id: organizationId,
      name: data.name,
      slug,
      display_name: data.display_name || data.name,
      description: data.description,
      long_description: data.long_description,
      type: data.type || ApiProductType.REST,
      visibility: data.visibility || ApiProductVisibility.PRIVATE,
      base_url: data.base_url,
      servers: data.servers,
      security_schemes: data.security_schemes,
      tags: data.tags,
      contact: data.contact,
      license: data.license,
      terms_of_service: data.terms_of_service,
      pricing: data.pricing,
      rate_limits: data.rate_limits || {
        default: { requests: 1000, window_seconds: 60 },
        per_plan: {},
        per_endpoint: {},
        burst_allowance: 0,
      },
      quotas: data.quotas,
      features: data.features,
      categories: data.categories,
      owner_id: data.owner_id,
      team_member_ids: data.team_member_ids,
      metadata: data.metadata,
      lifecycle: {
        created_at: new Date(),
        last_updated_at: new Date(),
      },
      status: ApiProductStatus.DRAFT,
    });

    const saved = await this.apiProductRepo.save(product);
    this.eventEmitter.emit('api.product.created', { apiProduct: saved });
    return saved;
  }

  async getApiProducts(organizationId: string, filters: ProductFilters = {}): Promise<{ items: ApiProduct[]; total: number }> {
    const { status, visibility, type, search, page = 1, limit = 20 } = filters;
    const qb = this.apiProductRepo.createQueryBuilder('product')
      .where('product.organization_id = :organizationId', { organizationId })
      .leftJoinAndSelect('product.owner', 'owner');

    if (status?.length) qb.andWhere('product.status IN (:...status)', { status });
    if (visibility?.length) qb.andWhere('product.visibility IN (:...visibility)', { visibility });
    if (type?.length) qb.andWhere('product.type IN (:...type)', { type });
    if (search) {
      qb.andWhere('(product.name ILIKE :search OR product.display_name ILIKE :search OR product.description ILIKE :search)', {
        search: `%${search}%`,
      });
    }

    qb.orderBy('product.updated_at', 'DESC')
      .skip((page - 1) * limit)
      .take(limit);

    const [items, total] = await qb.getManyAndCount();
    return { items, total };
  }

  async getApiProductById(organizationId: string, productId: string): Promise<ApiProduct | null> {
    return this.apiProductRepo.findOne({
      where: { id: productId, organization_id: organizationId },
      relations: ['owner', 'subscriptions', 'api_keys', 'documentation'],
    });
  }

  async getApiProductBySlug(organizationId: string, slug: string): Promise<ApiProduct | null> {
    return this.apiProductRepo.findOne({
      where: { slug, organization_id: organizationId },
      relations: ['owner'],
    });
  }

  async updateApiProduct(
    organizationId: string,
    productId: string,
    data: Partial<Pick<ApiProduct,
      'name' | 'display_name' | 'description' | 'long_description' | 'visibility' | 'base_url' |
      'servers' | 'security_schemes' | 'tags' | 'contact' | 'license' | 'terms_of_service' |
      'pricing' | 'rate_limits' | 'quotas' | 'features' | 'categories' | 'owner_id' |
      'team_member_ids' | 'metadata' | 'status'
    >>,
  ): Promise<ApiProduct> {
    const product = await this.getApiProductById(organizationId, productId);
    if (!product) throw new Error('API product not found');

    // Handle slug change if name changes
    if (data.name && data.name !== product.name) {
      const newSlug = data.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
      const existing = await this.apiProductRepo.findOne({ where: { organization_id: organizationId, slug: newSlug } });
      if (existing && existing.id !== productId) {
        throw new Error(`API product with name '${data.name}' already exists`);
      }
      product.slug = newSlug;
    }

    // Update lifecycle
    if (data.status && data.status !== product.status) {
      const now = new Date();
      product.lifecycle = {
        ...product.lifecycle,
        last_updated_at: now,
        ...(data.status === ApiProductStatus.PUBLISHED && !product.lifecycle.published_at ? { published_at: now } : {}),
        ...(data.status === ApiProductStatus.DEPRECATED ? { deprecated_at: now } : {}),
        ...(data.status === ApiProductStatus.RETIRED ? { retired_at: now } : {}),
      };
    }

    Object.assign(product, data);
    const saved = await this.apiProductRepo.save(product);
    this.eventEmitter.emit('api.product.updated', { apiProduct: saved });
    return saved;
  }

  async deleteApiProduct(organizationId: string, productId: string): Promise<void> {
    const product = await this.getApiProductById(organizationId, productId);
    if (!product) throw new Error('API product not found');

    // Check for active subscriptions
    const activeSubs = await this.apiSubscriptionRepo.count({
      where: { api_product_id: productId, status: In([ApiSubscriptionStatus.ACTIVE, ApiSubscriptionStatus.TRIAL]) },
    });
    if (activeSubs > 0) {
      throw new Error(`Cannot delete API product with ${activeSubs} active subscriptions`);
    }

    await this.apiProductRepo.remove(product);
    this.eventEmitter.emit('api.product.deleted', { apiProductId: productId });
  }

  async publishApiProduct(organizationId: string, productId: string): Promise<ApiProduct> {
    return this.updateApiProduct(organizationId, productId, { status: ApiProductStatus.PUBLISHED });
  }

  async deprecateApiProduct(organizationId: string, productId: string, message?: string): Promise<ApiProduct> {
    const product = await this.getApiProductById(organizationId, productId);
    if (!product) throw new Error('API product not found');

    product.status = ApiProductStatus.DEPRECATED;
    product.deprecated_at = new Date();
    product.deprecation_message = message;
    product.lifecycle = { ...product.lifecycle, deprecated_at: new Date(), last_updated_at: new Date() };

    const saved = await this.apiProductRepo.save(product);
    this.eventEmitter.emit('api.product.deprecated', { apiProduct: saved });
    return saved;
  }

  // ==================== Subscription Management ====================

  async createSubscription(
    organizationId: string,
    data: {
      api_product_id: string;
      subscriber_id: string;
      subscriber_name?: string;
      subscriber_email?: string;
      plan?: ApiSubscriptionPlan;
      trial_days?: number;
      quota_limits?: Record<string, number>;
      custom_rate_limits?: Record<string, { requests: number; window_seconds: number }>;
      allowed_ips?: string[];
      blocked_ips?: string[];
      webhook_config?: ApiSubscription['webhook_config'];
      notification_preferences?: ApiSubscription['notification_preferences'];
      metadata?: Record<string, any>;
    },
  ): Promise<ApiSubscription> {
    const product = await this.apiProductRepo.findOneBy({ id: data.api_product_id, organization_id: organizationId });
    if (!product) throw new Error('API product not found');

    const trialEndsAt = data.trial_days
      ? new Date(Date.now() + data.trial_days * 24 * 60 * 60 * 1000)
      : null;

    const subscription = this.apiSubscriptionRepo.create({
      organization_id: organizationId,
      api_product_id: data.api_product_id,
      subscriber_id: data.subscriber_id,
      subscriber_name: data.subscriber_name,
      subscriber_email: data.subscriber_email,
      plan: data.plan || ApiSubscriptionPlan.FREE,
      status: trialEndsAt ? ApiSubscriptionStatus.TRIAL : ApiSubscriptionStatus.PENDING,
      trial_ends_at: trialEndsAt,
      current_period_start: new Date(),
      current_period_end: trialEndsAt || new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
      quota_limits: data.quota_limits,
      custom_rate_limits: data.custom_rate_limits,
      allowed_ips: data.allowed_ips,
      blocked_ips: data.blocked_ips,
      webhook_config: data.webhook_config,
      notification_preferences: data.notification_preferences,
      metadata: data.metadata,
    });

    const saved = await this.apiSubscriptionRepo.save(subscription);
    this.eventEmitter.emit('api.subscription.created', { subscription: saved });
    return saved;
  }

  async getSubscriptions(organizationId: string, filters: SubscriptionFilters = {}): Promise<{ items: ApiSubscription[]; total: number }> {
    const { api_product_id, status, plan, subscriber_id, page = 1, limit = 20 } = filters;
    const qb = this.apiSubscriptionRepo.createQueryBuilder('sub')
      .where('sub.organization_id = :organizationId', { organizationId })
      .leftJoinAndSelect('sub.api_product', 'product')
      .leftJoinAndSelect('sub.api_key', 'key');

    if (api_product_id) qb.andWhere('sub.api_product_id = :api_product_id', { api_product_id });
    if (status?.length) qb.andWhere('sub.status IN (:...status)', { status });
    if (plan?.length) qb.andWhere('sub.plan IN (:...plan)', { plan });
    if (subscriber_id) qb.andWhere('sub.subscriber_id = :subscriber_id', { subscriber_id });

    qb.orderBy('sub.created_at', 'DESC')
      .skip((page - 1) * limit)
      .take(limit);

    const [items, total] = await qb.getManyAndCount();
    return { items, total };
  }

  async getSubscriptionById(organizationId: string, subscriptionId: string): Promise<ApiSubscription | null> {
    return this.apiSubscriptionRepo.findOne({
      where: { id: subscriptionId, organization_id: organizationId },
      relations: ['api_product', 'api_key'],
    });
  }

  async updateSubscription(
    organizationId: string,
    subscriptionId: string,
    data: Partial<Pick<ApiSubscription,
      'plan' | 'status' | 'quota_limits' | 'custom_rate_limits' | 'allowed_ips' | 'blocked_ips' |
      'webhook_config' | 'notification_preferences' | 'metadata'
    >>,
  ): Promise<ApiSubscription> {
    const subscription = await this.getSubscriptionById(organizationId, subscriptionId);
    if (!subscription) throw new Error('Subscription not found');

    Object.assign(subscription, data);
    const saved = await this.apiSubscriptionRepo.save(subscription);
    this.eventEmitter.emit('api.subscription.updated', { subscription: saved });
    return saved;
  }

  async cancelSubscription(organizationId: string, subscriptionId: string, reason?: string): Promise<ApiSubscription> {
    const subscription = await this.getSubscriptionById(organizationId, subscriptionId);
    if (!subscription) throw new Error('Subscription not found');

    subscription.status = ApiSubscriptionStatus.CANCELLED;
    subscription.cancelled_at = new Date();
    subscription.cancellation_reason = reason;

    // Revoke associated API key
    if (subscription.api_key_id) {
      await this.apiKeyRepo.update(subscription.api_key_id, { status: ApiKeyStatus.REVOKED });
    }

    const saved = await this.apiSubscriptionRepo.save(subscription);
    this.eventEmitter.emit('api.subscription.cancelled', { subscription: saved, reason });
    return saved;
  }

  // ==================== API Key Management ====================

  async generateApiKey(
    organizationId: string,
    data: {
      api_product_id: string;
      subscription_id?: string;
      name: string;
      type?: ApiKeyType;
      scopes?: string[];
      allowed_ips?: string[];
      allowed_origins?: string[];
      expires_in_days?: number;
      rate_limit_override?: { requests: number; window_seconds: number };
      quota_override?: Record<string, number>;
      metadata?: Record<string, any>;
    },
  ): Promise<{ apiKey: ApiKey; plainKey: string }> {
    const product = await this.apiProductRepo.findOneBy({ id: data.api_product_id, organization_id: organizationId });
    if (!product) throw new Error('API product not found');

    let subscription: ApiSubscription | null = null;
    if (data.subscription_id) {
      subscription = await this.apiSubscriptionRepo.findOneBy({ id: data.subscription_id, organization_id: organizationId });
      if (!subscription) throw new Error('Subscription not found');
      if (subscription.api_product_id !== data.api_product_id) {
        throw new Error('Subscription does not belong to this API product');
      }
    }

    // Generate key
    const prefix = this.getKeyPrefix(product.type, data.type || ApiKeyType.CLIENT);
    const randomPart = crypto.randomBytes(32).toString('base64url').substring(0, 43);
    const plainKey = `${prefix}${randomPart}`;
    const keyHash = crypto.createHash('sha256').update(plainKey).digest('hex');
    const lastFour = plainKey.slice(-4);

    const apiKey = this.apiKeyRepo.create({
      organization_id: organizationId,
      api_product_id: data.api_product_id,
      subscription_id: data.subscription_id,
      name: data.name,
      prefix,
      key_hash: keyHash,
      last_four: lastFour,
      type: data.type || ApiKeyType.CLIENT,
      scopes: data.scopes,
      allowed_ips: data.allowed_ips,
      allowed_origins: data.allowed_origins,
      expires_at: data.expires_in_days ? new Date(Date.now() + data.expires_in_days * 24 * 60 * 60 * 1000) : null,
      rate_limit_override: data.rate_limit_override,
      quota_override: data.quota_override,
      metadata: data.metadata,
    });

    const saved = await this.apiKeyRepo.save(apiKey);

    // Update subscription with API key
    if (subscription) {
      subscription.api_key_id = saved.id;
      subscription.status = ApiSubscriptionStatus.ACTIVE;
      await this.apiSubscriptionRepo.save(subscription);
    }

    this.eventEmitter.emit('api.key.created', { apiKey: saved, plainKey });
    return { apiKey: saved, plainKey };
  }

  private getKeyPrefix(productType: ApiProductType, keyType: ApiKeyType): string {
    const envPrefix = process.env.NODE_ENV === 'production' ? 'live' : 'test';
    const typePrefix = {
      [ApiKeyType.CLIENT]: 'sk',
      [ApiKeyType.SERVER]: 'sk',
      [ApiKeyType.PERSONAL]: 'pat',
      [ApiKeyType.WEBHOOK]: 'whsec',
      [ApiKeyType.PARTNER]: 'pk',
    }[keyType] || 'sk';
    return `${typePrefix}_${envPrefix}_`;
  }

  async getApiKeys(organizationId: string, filters: KeyFilters = {}): Promise<{ items: ApiKey[]; total: number }> {
    const { api_product_id, subscription_id, status, type, page = 1, limit = 20 } = filters;
    const qb = this.apiKeyRepo.createQueryBuilder('key')
      .where('key.organization_id = :organizationId', { organizationId })
      .leftJoinAndSelect('key.api_product', 'product')
      .leftJoinAndSelect('key.subscription', 'subscription');

    if (api_product_id) qb.andWhere('key.api_product_id = :api_product_id', { api_product_id });
    if (subscription_id) qb.andWhere('key.subscription_id = :subscription_id', { subscription_id });
    if (status?.length) qb.andWhere('key.status IN (:...status)', { status });
    if (type?.length) qb.andWhere('key.type IN (:...type)', { type });

    qb.orderBy('key.created_at', 'DESC')
      .skip((page - 1) * limit)
      .take(limit);

    const [items, total] = await qb.getManyAndCount();
    return { items, total };
  }

  async getApiKeyById(organizationId: string, keyId: string): Promise<ApiKey | null> {
    return this.apiKeyRepo.findOne({
      where: { id: keyId, organization_id: organizationId },
      relations: ['api_product', 'subscription'],
    });
  }

  async revokeApiKey(organizationId: string, keyId: string, reason?: string): Promise<ApiKey> {
    const apiKey = await this.getApiKeyById(organizationId, keyId);
    if (!apiKey) throw new Error('API key not found');

    apiKey.status = ApiKeyStatus.REVOKED;
    apiKey.revoked_at = new Date();
    apiKey.revocation_reason = reason;

    const saved = await this.apiKeyRepo.save(apiKey);
    this.eventEmitter.emit('api.key.revoked', { apiKey: saved, reason });
    return saved;
  }

  async rotateApiKey(organizationId: string, keyId: string): Promise<{ apiKey: ApiKey; plainKey: string }> {
    const oldKey = await this.getApiKeyById(organizationId, keyId);
    if (!oldKey) throw new Error('API key not found');

    // Revoke old key
    oldKey.status = ApiKeyStatus.REVOKED;
    oldKey.revoked_at = new Date();
    oldKey.revocation_reason = 'Rotated';
    await this.apiKeyRepo.save(oldKey);

    // Generate new key
    const { apiKey: newKey, plainKey } = await this.generateApiKey(organizationId, {
      api_product_id: oldKey.api_product_id,
      subscription_id: oldKey.subscription_id,
      name: oldKey.name,
      type: oldKey.type,
      scopes: oldKey.scopes,
      allowed_ips: oldKey.allowed_ips,
      allowed_origins: oldKey.allowed_origins,
      expires_in_days: oldKey.expires_at ? Math.ceil((oldKey.expires_at.getTime() - Date.now()) / (24 * 60 * 60 * 1000)) : undefined,
      rate_limit_override: oldKey.rate_limit_override,
      quota_override: oldKey.quota_override,
      metadata: { ...oldKey.metadata, rotated_from: keyId, rotated_at: new Date().toISOString() },
    });

    this.eventEmitter.emit('api.key.rotated', { oldKeyId: keyId, newKey: newKey });
    return { apiKey: newKey, plainKey };
  }

  // ==================== Usage Tracking ====================

  async recordUsage(
    organizationId: string,
    data: {
      api_product_id: string;
      api_subscription_id?: string;
      api_key_id?: string;
      method: string;
      path: string;
      endpoint?: string;
      status_code: number;
      status: ApiUsageStatus;
      request_size_bytes?: number;
      response_size_bytes?: number;
      response_time_ms?: number;
      upstream_response_time_ms?: number;
      gateway_processing_time_ms?: number;
      request_headers?: Record<string, string>;
      response_headers?: Record<string, string>;
      error_message?: string;
      error_details?: Record<string, any>;
      client_ip?: string;
      user_agent?: string;
      referer?: string;
      country?: string;
      region?: string;
      city?: string;
      metadata?: Record<string, any>;
    },
  ): Promise<ApiUsage> {
    const product = await this.apiProductRepo.findOneBy({ id: data.api_product_id, organization_id: organizationId });
    if (!product) throw new Error('API product not found');

    // Normalize endpoint
    const endpoint = data.endpoint || this.normalizePath(data.path);

    const usage = this.apiUsageRepo.create({
      organization_id: organizationId,
      api_product_id: data.api_product_id,
      api_subscription_id: data.api_subscription_id,
      api_key_id: data.api_key_id,
      method: data.method.toUpperCase(),
      path: data.path,
      endpoint,
      status_code: data.status_code,
      status: data.status,
      request_size_bytes: data.request_size_bytes || 0,
      response_size_bytes: data.response_size_bytes || 0,
      response_time_ms: data.response_time_ms,
      upstream_response_time_ms: data.upstream_response_time_ms,
      gateway_processing_time_ms: data.gateway_processing_time_ms,
      request_headers: data.request_headers,
      response_headers: data.response_headers,
      error_message: data.error_message,
      error_details: data.error_details,
      client_ip: data.client_ip,
      user_agent: data.user_agent,
      referer: data.referer,
      country: data.country,
      region: data.region,
      city: data.city,
      metadata: data.metadata,
    });

    const saved = await this.apiUsageRepo.save(usage);

    // Update product metrics
    await this.updateProductMetrics(data.api_product_id, data.status, data.response_time_ms);

    // Update subscription/api key metrics
    if (data.api_subscription_id) {
      await this.apiSubscriptionRepo.increment({ id: data.api_subscription_id }, 'usage_charges', 0);
    }
    if (data.api_key_id) {
      await this.apiKeyRepo.increment({ id: data.api_key_id }, 'total_requests', 1);
      if (data.status === ApiUsageStatus.ERROR) {
        await this.apiKeyRepo.increment({ id: data.api_key_id }, 'total_errors', 1);
      }
      if (data.response_time_ms) {
        await this.apiKeyRepo.update(data.api_key_id, { avg_response_time_ms: data.response_time_ms });
      }
    }

    return saved;
  }

  private normalizePath(path: string): string {
    // Replace UUIDs, IDs, etc. with placeholders
    return path
      .replace(/\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi, '/:uuid')
      .replace(/\/\d+/g, '/:id')
      .replace(/\/[a-zA-Z0-9_-]{20,}/g, '/:token');
  }

  private async updateProductMetrics(productId: string, status: ApiUsageStatus, responseTime?: number): Promise<void> {
    await this.apiProductRepo.increment({ id: productId }, 'total_requests', 1);
    if (status === ApiUsageStatus.ERROR) {
      await this.apiProductRepo.increment({ id: productId }, 'total_errors', 1);
    }
    if (responseTime !== undefined) {
      // Simplified: just update to latest value
      await this.apiProductRepo.update(productId, { avg_response_time_ms: responseTime });
    }
  }

  async getUsage(organizationId: string, filters: UsageFilters = {}): Promise<{ items: ApiUsage[]; total: number }> {
    const { api_product_id, api_subscription_id, api_key_id, status, method, path, timestamp_after, timestamp_before, page = 1, limit = 50 } = filters;
    const qb = this.apiUsageRepo.createQueryBuilder('usage')
      .where('usage.organization_id = :organizationId', { organizationId });

    if (api_product_id) qb.andWhere('usage.api_product_id = :api_product_id', { api_product_id });
    if (api_subscription_id) qb.andWhere('usage.api_subscription_id = :api_subscription_id', { api_subscription_id });
    if (api_key_id) qb.andWhere('usage.api_key_id = :api_key_id', { api_key_id });
    if (status?.length) qb.andWhere('usage.status IN (:...status)', { status });
    if (method?.length) qb.andWhere('usage.method IN (:...method)', { method });
    if (path) qb.andWhere('usage.path LIKE :path', { path: `%${path}%` });
    if (timestamp_after) qb.andWhere('usage.timestamp >= :timestamp_after', { timestamp_after });
    if (timestamp_before) qb.andWhere('usage.timestamp <= :timestamp_before', { timestamp_before });

    qb.orderBy('usage.timestamp', 'DESC')
      .skip((page - 1) * limit)
      .take(limit);

    const [items, total] = await qb.getManyAndCount();
    return { items, total };
  }

  // ==================== Documentation ====================

  async createDocumentation(
    organizationId: string,
    data: {
      api_product_id: string;
      version: string;
      type?: ApiDocumentationType;
      content: string;
      created_by?: string;
      changelog?: ApiDocumentation['changelog'];
      metadata?: Record<string, any>;
    },
  ): Promise<ApiDocumentation> {
    const product = await this.apiProductRepo.findOneBy({ id: data.api_product_id, organization_id: organizationId });
    if (!product) throw new Error('API product not found');

    // Validate content based on type
    if (data.type === ApiDocumentationType.OPENAPI || data.type === ApiDocumentationType.ASYNCAPI) {
      try {
        JSON.parse(data.content);
      } catch {
        throw new Error('OpenAPI/AsyncAPI content must be valid JSON');
      }
    }

    const doc = this.apiDocumentationRepo.create({
      organization_id: organizationId,
      api_product_id: data.api_product_id,
      version: data.version,
      type: data.type || ApiDocumentationType.OPENAPI,
      content: data.content,
      status: ApiDocumentationStatus.DRAFT,
      created_by: data.created_by,
      changelog: data.changelog,
      metadata: data.metadata,
    });

    const saved = await this.apiDocumentationRepo.save(doc);
    this.eventEmitter.emit('api.documentation.created', { documentation: saved });
    return saved;
  }

  async getDocumentation(organizationId: string, apiProductId: string, version?: string): Promise<ApiDocumentation | null> {
    const where: any = { api_product_id: apiProductId, organization_id: organizationId };
    if (version) where.version = version;
    else where.status = ApiDocumentationStatus.PUBLISHED;

    return this.apiDocumentationRepo.findOne({
      where,
      order: { version: 'DESC' },
    });
  }

  async publishDocumentation(organizationId: string, docId: string): Promise<ApiDocumentation> {
    const doc = await this.apiDocumentationRepo.findOneBy({ id: docId, organization_id: organizationId });
    if (!doc) throw new Error('Documentation not found');

    doc.status = ApiDocumentationStatus.PUBLISHED;
    doc.published_at = new Date();
    // In production, would parse and validate content

    const saved = await this.apiDocumentationRepo.save(doc);
    this.eventEmitter.emit('api.documentation.published', { documentation: saved });
    return saved;
  }

  // ==================== Dashboard ====================

  async getApiManagementDashboard(organizationId: string): Promise<{
    total_products: number;
    published_products: number;
    total_subscriptions: number;
    active_subscriptions: number;
    total_api_keys: number;
    active_api_keys: number;
    total_requests_24h: number;
    avg_response_time_ms: number;
    error_rate: number;
    top_products_by_usage: ApiProduct[];
    recent_errors: ApiUsage[];
  }> {
    const totalProducts = await this.apiProductRepo.count({ where: { organization_id: organizationId } });
    const publishedProducts = await this.apiProductRepo.count({ where: { organization_id: organizationId, status: ApiProductStatus.PUBLISHED } });

    const totalSubscriptions = await this.apiSubscriptionRepo.count({ where: { organization_id: organizationId } });
    const activeSubscriptions = await this.apiSubscriptionRepo.count({ where: { organization_id: organizationId, status: ApiSubscriptionStatus.ACTIVE } });

    const totalApiKeys = await this.apiKeyRepo.count({ where: { organization_id: organizationId } });
    const activeApiKeys = await this.apiKeyRepo.count({ where: { organization_id: organizationId, status: ApiKeyStatus.ACTIVE } });

    const since = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const usage24h = await this.apiUsageRepo.find({
      where: { organization_id: organizationId, timestamp: Between(since, new Date()) },
    });

    const totalRequests24h = usage24h.length;
    const errors24h = usage24h.filter(u => u.status === ApiUsageStatus.ERROR).length;
    const errorRate = totalRequests24h > 0 ? errors24h / totalRequests24h : 0;

    const responseTimes = usage24h.filter(u => u.response_time_ms !== null).map(u => u.response_time_ms!);
    const avgResponseTime = responseTimes.length > 0 ? responseTimes.reduce((a, b) => a + b, 0) / responseTimes.length : 0;

    const topProducts = await this.apiProductRepo.find({
      where: { organization_id: organizationId },
      order: { total_requests: 'DESC' },
      take: 5,
    });

    const recentErrors = await this.apiUsageRepo.find({
      where: { organization_id: organizationId, status: ApiUsageStatus.ERROR },
      order: { timestamp: 'DESC' },
      take: 10,
    });

    return {
      total_products: totalProducts,
      published_products: publishedProducts,
      total_subscriptions: totalSubscriptions,
      active_subscriptions: activeSubscriptions,
      total_api_keys: totalApiKeys,
      active_api_keys: activeApiKeys,
      total_requests_24h: totalRequests24h,
      avg_response_time_ms: Math.round(avgResponseTime * 100) / 100,
      error_rate: Math.round(errorRate * 10000) / 100,
      top_products_by_usage: topProducts,
      recent_errors: recentErrors,
    };
  }
}
