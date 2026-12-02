import {
  Injectable,
  Logger,
  BadRequestException,
  NotFoundException,
  ForbiddenException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In, LessThan, MoreThan, Between } from 'typeorm';
import { Cron, CronExpression } from '@nestjs/schedule';
import * as crypto from 'crypto';
import { EventEmitter2 } from '@nestjs/event-emitter';

import { Organization } from '../iam/entities/organization.entity';
import { User } from '../iam/entities/user.entity';

import {
  ApiProduct,
  ApiProductStatus,
  ApiSubscription,
  ApiSubscriptionStatus,
  ApiKey,
  ApiKeyStatus,
  ApiUsageLog,
  ApiDocumentation,
  DeveloperApplication,
  DeveloperApplicationCredential,
  SandboxEnvironment,
  SandboxEnvironmentStatus,
  WebhookEndpoint,
  WebhookDelivery,
  WebhookEventStatus,
  ApiAnalytics,
} from './entities';

import { AuditService } from '../audit/audit.service';
import { NotificationsService } from '../notifications/services/notification.service';
import { CryptoService } from '../auth/services/crypto.service';
import { HttpService } from '@nestjs/axios';
import { firstValueFrom } from 'rxjs';

@Injectable()
export class DeveloperPlatformService {
  private readonly logger = new Logger(DeveloperPlatformService.name);

  constructor(
    @InjectRepository(ApiProduct)
    private readonly apiProductRepo: Repository<ApiProduct>,
    @InjectRepository(ApiSubscription)
    private readonly subscriptionRepo: Repository<ApiSubscription>,
    @InjectRepository(ApiKey)
    private readonly apiKeyRepo: Repository<ApiKey>,
    @InjectRepository(ApiUsageLog)
    private readonly usageLogRepo: Repository<ApiUsageLog>,
    @InjectRepository(ApiDocumentation)
    private readonly documentationRepo: Repository<ApiDocumentation>,
    @InjectRepository(DeveloperApplication)
    private readonly appRepo: Repository<DeveloperApplication>,
    @InjectRepository(DeveloperApplicationCredential)
    private readonly appCredentialRepo: Repository<DeveloperApplicationCredential>,
    @InjectRepository(SandboxEnvironment)
    private readonly sandboxRepo: Repository<SandboxEnvironment>,
    @InjectRepository(WebhookEndpoint)
    private readonly webhookEndpointRepo: Repository<WebhookEndpoint>,
    @InjectRepository(WebhookDelivery)
    private readonly webhookDeliveryRepo: Repository<WebhookDelivery>,
    @InjectRepository(ApiAnalytics)
    private readonly analyticsRepo: Repository<ApiAnalytics>,
    @InjectRepository(Organization)
    private readonly orgRepo: Repository<Organization>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    private readonly auditService: AuditService,
    private readonly notificationsService: NotificationsService,
    private readonly cryptoService: CryptoService,
    private readonly httpService: HttpService,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  /**
   * Adapter for the shared notification service: it stores notifications per
   * user, so an organisation-wide message is broadcast to active members and a
   * targeted one is delivered straight to that user.
   */
  private notify(payload: {
    organization_id: string;
    user_id?: string;
    type: string;
    title: string;
    message: string;
    resource_type?: string;
    resource_id?: string;
  }): Promise<unknown> {
    const metadata = {
      resource_type: payload.resource_type,
      resource_id: payload.resource_id,
    };
    if (payload.user_id) {
      return this.notificationsService.sendInApp(payload.user_id, {
        type: payload.type,
        title: payload.title,
        body: payload.message,
        metadata,
      });
    }
    return this.notificationsService.broadcast(payload.organization_id, {
      type: payload.type,
      title: payload.title,
      body: payload.message,
      metadata,
    });
  }

  // ==================== API PRODUCT MANAGEMENT ====================

  async createApiProduct(
    organizationId: string,
    userId: string,
    data: {
      name: string;
      description?: string;
      version?: string;
      visibility?: 'private' | 'public' | 'partner';
      apis: Array<{
        path: string;
        method: string;
        summary: string;
        description?: string;
        parameters?: Record<string, any>;
        responses?: Record<string, any>;
        security?: string[];
        tags?: string[];
      }>;
      authentication?: Record<string, any>;
      rateLimits?: Record<string, any>;
      quotas?: Record<string, any>;
      termsOfService?: Record<string, any>;
      metadata?: Record<string, any>;
    },
  ): Promise<ApiProduct> {
    await this.validateOrgAccess(userId, organizationId);

    const product = this.apiProductRepo.create({
      organization_id: organizationId,
      name: data.name,
      description: data.description,
      version: data.version || '1.0.0',
      visibility: data.visibility || 'private',
      apis: data.apis,
      authentication: data.authentication || { type: 'api_key' },
      rate_limits: data.rateLimits || { requests_per_minute: 60, requests_per_day: 10000 },
      quotas: data.quotas || { daily: 10000, monthly: 100000 },
      terms_of_service: data.termsOfService,
      metadata: data.metadata,
      created_by: userId,
      status: ApiProductStatus.DRAFT,
    });

    const saved = await this.apiProductRepo.save(product);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'api_product_created',
      resource_type: 'api_product',
      resource_id: saved.id,
      metadata: { name: data.name, version: data.version },
    });

    return saved;
  }

  async getApiProducts(
    organizationId: string,
    filters?: { status?: ApiProductStatus; visibility?: string; limit?: number; offset?: number },
  ): Promise<{ data: ApiProduct[]; total: number }> {
    const qb = this.apiProductRepo
      .createQueryBuilder('p')
      .leftJoinAndSelect('p.creator', 'c')
      .where('p.organization_id = :orgId', { orgId: organizationId });

    if (filters?.status) qb.andWhere('p.status = :status', { status: filters.status });
    if (filters?.visibility) qb.andWhere('p.visibility = :visibility', { visibility: filters.visibility });

    const total = await qb.getCount();
    qb.orderBy('p.created_at', 'DESC');
    if (filters?.limit) qb.limit(filters.limit);
    if (filters?.offset) qb.offset(filters.offset);

    const data = await qb.getMany();
    return { data, total };
  }

  async getApiProductById(organizationId: string, productId: string): Promise<ApiProduct> {
    const product = await this.apiProductRepo.findOne({
      where: { id: productId, organization_id: organizationId },
      relations: ['creator', 'subscriptions', 'documentation'],
    });

    if (!product) throw new NotFoundException('API product not found');
    return product;
  }

  async publishApiProduct(organizationId: string, productId: string, userId: string): Promise<ApiProduct> {
    const product = await this.getApiProductById(organizationId, productId);

    if (product.status === ApiProductStatus.PUBLISHED) {
      throw new BadRequestException('API product already published');
    }

    product.status = ApiProductStatus.PUBLISHED;
    product.published_at = new Date();

    const saved = await this.apiProductRepo.save(product);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'api_product_published',
      resource_type: 'api_product',
      resource_id: productId,
    });

    this.eventEmitter.emit('api_product.published', { product: saved, organizationId });
    return saved;
  }

  async deprecateApiProduct(organizationId: string, productId: string, userId: string): Promise<ApiProduct> {
    const product = await this.getApiProductById(organizationId, productId);

    product.status = ApiProductStatus.DEPRECATED;
    product.deprecated_at = new Date();

    const saved = await this.apiProductRepo.save(product);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'api_product_deprecated',
      resource_type: 'api_product',
      resource_id: productId,
    });

    return saved;
  }

  // ==================== SUBSCRIPTION MANAGEMENT ====================

  async subscribeToApiProduct(
    organizationId: string,
    userId: string,
    data: { apiProductId: string; scopes?: string[] },
  ): Promise<ApiSubscription> {
    const subscriberOrg = await this.orgRepo.findOne({ where: { id: organizationId } });
    if (!subscriberOrg) throw new NotFoundException('Organization not found');

    const apiProduct = await this.apiProductRepo.findOne({
      where: { id: data.apiProductId, status: ApiProductStatus.PUBLISHED },
    });
    if (!apiProduct) throw new NotFoundException('API product not found or not published');

    // Check if already subscribed
    const existing = await this.subscriptionRepo.findOne({
      where: { api_product_id: data.apiProductId, subscriber_id: organizationId },
    });
    if (existing) throw new BadRequestException('Already subscribed to this API product');

    const subscription = this.subscriptionRepo.create({
      organization_id: apiProduct.organization_id, // Provider's org
      api_product_id: data.apiProductId,
      subscriber_id: organizationId,
      status: apiProduct.visibility === 'public' ? ApiSubscriptionStatus.ACTIVE : ApiSubscriptionStatus.PENDING,
      approved_scopes: data.scopes || [],
    });

    const saved = await this.subscriptionRepo.save(subscription);

    // Create default API key
    await this.createApiKey(apiProduct.organization_id, saved.id, userId, { name: 'Default Key' });

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'api_subscription_created',
      resource_type: 'api_subscription',
      resource_id: saved.id,
      metadata: { api_product_id: data.apiProductId },
    });

    // Notify provider if approval needed
    if (subscription.status === ApiSubscriptionStatus.PENDING) {
      this.notify({
        organization_id: apiProduct.organization_id,
        type: 'api_subscription_request',
        title: 'New API Subscription Request',
        message: `${subscriberOrg.name} requested access to ${apiProduct.name}`,
        resource_type: 'api_subscription',
        resource_id: saved.id,
      }).catch(() => {});
    }

    return saved;
  }

  async approveSubscription(
    organizationId: string,
    subscriptionId: string,
    userId: string,
    data: { approved: boolean; scopes?: string[]; reason?: string },
  ): Promise<ApiSubscription> {
    const subscription = await this.subscriptionRepo.findOne({
      where: { id: subscriptionId, organization_id: organizationId },
      relations: ['apiProduct'],
    });
    if (!subscription) throw new NotFoundException('Subscription not found');

    if (data.approved) {
      subscription.status = ApiSubscriptionStatus.ACTIVE;
      subscription.approved_scopes = data.scopes || subscription.approved_scopes;
      subscription.approved_by = userId;
      subscription.approved_at = new Date();
    } else {
      subscription.status = ApiSubscriptionStatus.CANCELLED;
      subscription.cancelled_at = new Date();
    }

    const saved = await this.subscriptionRepo.save(subscription);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'api_subscription_approved',
      resource_type: 'api_subscription',
      resource_id: subscriptionId,
      metadata: { approved: data.approved },
    });

    // Notify subscriber
    this.notify({
      organization_id: subscription.subscriber_id,
      type: 'api_subscription_approved',
      title: data.approved ? 'API Subscription Approved' : 'API Subscription Rejected',
      message: data.approved
        ? `Your subscription to ${subscription.apiProduct.name} has been approved`
        : `Your subscription to ${subscription.apiProduct.name} was rejected: ${data.reason}`,
      resource_type: 'api_subscription',
      resource_id: subscriptionId,
    }).catch(() => {});

    return saved;
  }

  async getSubscriptions(
    organizationId: string,
    filters?: { status?: ApiSubscriptionStatus; apiProductId?: string; subscriberId?: string; limit?: number; offset?: number },
  ): Promise<{ data: ApiSubscription[]; total: number }> {
    const qb = this.subscriptionRepo
      .createQueryBuilder('s')
      .leftJoinAndSelect('s.apiProduct', 'p')
      .leftJoinAndSelect('s.subscriber', 'sub')
      .where('s.organization_id = :orgId', { orgId: organizationId });

    if (filters?.status) qb.andWhere('s.status = :status', { status: filters.status });
    if (filters?.apiProductId) qb.andWhere('s.api_product_id = :apiProductId', { apiProductId: filters.apiProductId });
    if (filters?.subscriberId) qb.andWhere('s.subscriber_id = :subscriberId', { subscriberId: filters.subscriberId });

    const total = await qb.getCount();
    qb.orderBy('s.created_at', 'DESC');
    if (filters?.limit) qb.limit(filters.limit);
    if (filters?.offset) qb.offset(filters.offset);

    const data = await qb.getMany();
    return { data, total };
  }

  // ==================== API KEY MANAGEMENT ====================

  async createApiKey(
    organizationId: string,
    subscriptionId: string,
    userId: string,
    data: { name: string; scopes?: string[]; rateLimits?: Record<string, any>; expiresAt?: Date },
  ): Promise<ApiKey> {
    const subscription = await this.subscriptionRepo.findOne({ where: { id: subscriptionId } });
    if (!subscription) throw new NotFoundException('Subscription not found');
    if (subscription.status !== ApiSubscriptionStatus.ACTIVE) {
      throw new BadRequestException('Subscription must be active to create API keys');
    }

    // Generate API key
    const keyPrefix = `ind_${crypto.randomBytes(4).toString('hex')}`;
    const keySecret = crypto.randomBytes(32).toString('hex');
    const fullKey = `${keyPrefix}_${keySecret}`;
    const keyHash = crypto.createHash('sha256').update(fullKey).digest('hex');

    const apiKey = this.apiKeyRepo.create({
      subscription_id: subscriptionId,
      organization_id: organizationId,
      name: data.name,
      key_prefix: keyPrefix,
      key_hash: keyHash,
      scopes: data.scopes || subscription.approved_scopes,
      rate_limits: data.rateLimits || subscription.apiProduct?.rate_limits,
      expires_at: data.expiresAt,
      status: ApiKeyStatus.ACTIVE,
    });

    const saved = await this.apiKeyRepo.save(apiKey);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'api_key_created',
      resource_type: 'api_key',
      resource_id: saved.id,
      metadata: { subscription_id: subscriptionId, name: data.name },
    });

    // Return the full key only once
    (saved as any).key = fullKey;

    return saved;
  }

  async revokeApiKey(organizationId: string, keyId: string, userId: string, reason?: string): Promise<ApiKey> {
    const apiKey = await this.apiKeyRepo.findOne({ where: { id: keyId, organization_id: organizationId } });
    if (!apiKey) throw new NotFoundException('API key not found');

    apiKey.status = ApiKeyStatus.REVOKED;
    apiKey.revoked_at = new Date();
    apiKey.revoked_by = userId;
    apiKey.revocation_reason = reason;

    const saved = await this.apiKeyRepo.save(apiKey);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'api_key_revoked',
      resource_type: 'api_key',
      resource_id: keyId,
      metadata: { reason },
    });

    return saved;
  }

  async getApiKeys(organizationId: string, subscriptionId?: string): Promise<ApiKey[]> {
    const qb = this.apiKeyRepo.createQueryBuilder('k').where('k.organization_id = :orgId', { orgId: organizationId });
    if (subscriptionId) qb.andWhere('k.subscription_id = :subscriptionId', { subscriptionId });
    return qb.orderBy('k.created_at', 'DESC').getMany();
  }

  // ==================== USAGE LOGGING ====================

  async logApiUsage(data: {
    apiKeyId: string;
    organizationId: string;
    apiProductId?: string;
    endpoint: string;
    method: string;
    statusCode: number;
    responseTimeMs: number;
    requestSizeBytes?: number;
    responseSizeBytes?: number;
    clientIp?: string;
    userAgent?: string;
    requestHeaders?: Record<string, any>;
    responseHeaders?: Record<string, any>;
    isError?: boolean;
    errorMessage?: string;
  }): Promise<ApiUsageLog> {
    const apiKey = await this.apiKeyRepo.findOne({ where: { id: data.apiKeyId } });
    if (!apiKey) throw new NotFoundException('API key not found');

    // Update last used timestamp
    apiKey.last_used_at = new Date();
    await this.apiKeyRepo.save(apiKey);

    const log = this.usageLogRepo.create({
      api_key_id: data.apiKeyId,
      organization_id: data.organizationId,
      api_product_id: data.apiProductId,
      endpoint: data.endpoint,
      method: data.method,
      status_code: data.statusCode,
      response_time_ms: data.responseTimeMs,
      request_size_bytes: data.requestSizeBytes,
      response_size_bytes: data.responseSizeBytes,
      client_ip: data.clientIp,
      user_agent: data.userAgent,
      request_headers: data.requestHeaders,
      response_headers: data.responseHeaders,
      is_error: data.isError || data.statusCode >= 400,
      error_message: data.errorMessage,
    });

    return this.usageLogRepo.save(log);
  }

  async getUsageLogs(
    organizationId: string,
    filters?: { apiKeyId?: string; apiProductId?: string; fromDate?: Date; toDate?: Date; limit?: number; offset?: number },
  ): Promise<{ data: ApiUsageLog[]; total: number }> {
    const qb = this.usageLogRepo
      .createQueryBuilder('l')
      .leftJoinAndSelect('l.apiKey', 'k')
      .leftJoinAndSelect('l.apiProduct', 'p')
      .where('l.organization_id = :orgId', { orgId: organizationId });

    if (filters?.apiKeyId) qb.andWhere('l.api_key_id = :apiKeyId', { apiKeyId: filters.apiKeyId });
    if (filters?.apiProductId) qb.andWhere('l.api_product_id = :apiProductId', { apiProductId: filters.apiProductId });
    if (filters?.fromDate) qb.andWhere('l.created_at >= :fromDate', { fromDate: filters.fromDate });
    if (filters?.toDate) qb.andWhere('l.created_at <= :toDate', { toDate: filters.toDate });

    const total = await qb.getCount();
    qb.orderBy('l.created_at', 'DESC');
    if (filters?.limit) qb.limit(filters.limit);
    if (filters?.offset) qb.offset(filters.offset);

    const data = await qb.getMany();
    return { data, total };
  }

  // ==================== DOCUMENTATION ====================

  async createDocumentation(
    organizationId: string,
    productId: string,
    userId: string,
    data: {
      type: ApiDocumentation['type'];
      title: string;
      content?: string;
      filePath?: string;
      version?: number;
      isPublished?: boolean;
    },
  ): Promise<ApiDocumentation> {
    const product = await this.getApiProductById(organizationId, productId);

    const doc = this.documentationRepo.create({
      api_product_id: productId,
      type: data.type,
      title: data.title,
      content: data.content,
      file_path: data.filePath,
      version: data.version || 1,
      is_published: data.isPublished !== false,
    });

    return this.documentationRepo.save(doc);
  }

  async getDocumentation(productId: string): Promise<ApiDocumentation[]> {
    return this.documentationRepo.find({ where: { api_product_id: productId, is_published: true } });
  }

  // ==================== DEVELOPER APPLICATIONS ====================

  async createDeveloperApplication(
    organizationId: string,
    userId: string,
    data: {
      name: string;
      description?: string;
      website?: string;
      logoUrl?: string;
      redirectUris?: string[];
      scopes?: string[];
    },
  ): Promise<DeveloperApplication & { client_credentials: { client_id: string; client_secret: string } }> {
    await this.validateOrgAccess(userId, organizationId);

    const app = this.appRepo.create({
      organization_id: organizationId,
      owner_id: userId,
      name: data.name,
      description: data.description,
      website: data.website,
      logo_url: data.logoUrl,
      redirect_uris: data.redirectUris || [],
      scopes: data.scopes || [],
      status: 'pending',
    });

    const saved = await this.appRepo.save(app);

    // Create OAuth2 credentials
    const clientId = `ind_app_${crypto.randomBytes(8).toString('hex')}`;
    const clientSecret = crypto.randomBytes(32).toString('hex');
    const clientSecretHash = crypto.createHash('sha256').update(clientSecret).digest('hex');

    await this.appCredentialRepo.save(
      this.appCredentialRepo.create({
        application_id: saved.id,
        type: 'oauth2_client',
        client_id: clientId,
        client_secret_hash: clientSecretHash,
        config: { redirect_uris: data.redirectUris },
      }),
    );

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'developer_application_created',
      resource_type: 'developer_application',
      resource_id: saved.id,
      metadata: { name: data.name },
    });

    // Return the secret once without replacing the credentials relation.
    return { ...saved, client_credentials: { client_id: clientId, client_secret: clientSecret } };
  }

  async getDeveloperApplications(organizationId: string, ownerId?: string): Promise<DeveloperApplication[]> {
    const qb = this.appRepo
      .createQueryBuilder('a')
      .leftJoinAndSelect('a.credentials', 'c')
      .leftJoinAndSelect('a.owner', 'o')
      .where('a.organization_id = :orgId', { orgId: organizationId });
    if (ownerId) qb.andWhere('a.owner_id = :ownerId', { ownerId });
    return qb.orderBy('a.created_at', 'DESC').getMany();
  }

  // ==================== SANDBOX ENVIRONMENTS ====================

  async createSandboxEnvironment(
    organizationId: string,
    userId: string,
    data: {
      name: string;
      description?: string;
      config?: Record<string, any>;
      expiresAt?: Date;
    },
  ): Promise<SandboxEnvironment> {
    await this.validateOrgAccess(userId, organizationId);

    const sandbox = this.sandboxRepo.create({
      organization_id: organizationId,
      owner_id: userId,
      name: data.name,
      description: data.description,
      config: data.config || {},
      status: SandboxEnvironmentStatus.PROVISIONING,
      expires_at: data.expiresAt || new Date(Date.now() + 30 * 24 * 60 * 60 * 1000), // 30 days default
    });

    const saved = await this.sandboxRepo.save(sandbox);

    // Simulate provisioning
    this.provisionSandbox(saved.id).catch((err) => {
      this.logger.error(`Sandbox provisioning failed: ${err.message}`);
    });

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'sandbox_created',
      resource_type: 'sandbox_environment',
      resource_id: saved.id,
      metadata: { name: data.name },
    });

    return saved;
  }

  private async provisionSandbox(sandboxId: string): Promise<void> {
    await new Promise((resolve) => setTimeout(resolve, 5000)); // Simulate provisioning time

    const sandbox = await this.sandboxRepo.findOne({ where: { id: sandboxId } });
    if (sandbox) {
      sandbox.status = SandboxEnvironmentStatus.READY;
      sandbox.endpoints = {
        base_url: `https://sandbox-${sandbox.id}.indnet.dev`,
        api_url: `https://sandbox-${sandbox.id}.indnet.dev/api`,
        docs_url: `https://sandbox-${sandbox.id}.indnet.dev/docs`,
      };
      sandbox.test_data = {
        products: [],
        orders: [],
        users: [],
      };
      await this.sandboxRepo.save(sandbox);
    }
  }

  async getSandboxEnvironments(organizationId: string, ownerId?: string): Promise<SandboxEnvironment[]> {
    const qb = this.sandboxRepo.createQueryBuilder('s').where('s.organization_id = :orgId', { orgId: organizationId });
    if (ownerId) qb.andWhere('s.owner_id = :ownerId', { ownerId });
    return qb.orderBy('s.created_at', 'DESC').getMany();
  }

  // ==================== WEBHOOKS ====================

  async createWebhookEndpoint(
    organizationId: string,
    data: {
      subscriberId?: string;
      url: string;
      events: string[];
      headers?: Record<string, string>;
      secret?: string;
      filter?: Record<string, any>;
    },
  ): Promise<WebhookEndpoint> {
    const endpoint = this.webhookEndpointRepo.create({
      organization_id: organizationId,
      subscriber_id: data.subscriberId,
      url: data.url,
      events: data.events,
      headers: data.headers,
      secret: data.secret ? { hmac: data.secret } : undefined,
      filter: data.filter,
      status: 'active',
    });

    return this.webhookEndpointRepo.save(endpoint);
  }

  async triggerWebhook(
    organizationId: string,
    eventType: string,
    payload: Record<string, any>,
    filters?: Record<string, any>,
  ): Promise<void> {
    const endpoints = await this.webhookEndpointRepo.find({
      where: { organization_id: organizationId, status: 'active' },
    });

    for (const endpoint of endpoints) {
      if (!endpoint.events.includes(eventType)) continue;
      if (endpoint.filter && !this.matchFilter(endpoint.filter, payload)) continue;

      const delivery = this.webhookDeliveryRepo.create({
        endpoint_id: endpoint.id,
        event_type: eventType,
        payload,
        status: WebhookEventStatus.PENDING,
        attempt: 0,
      });

      await this.webhookDeliveryRepo.save(delivery);
      this.deliverWebhook(delivery.id, endpoint).catch(() => {});
    }
  }

  private async deliverWebhook(deliveryId: string, endpoint: WebhookEndpoint): Promise<void> {
    const delivery = await this.webhookDeliveryRepo.findOne({ where: { id: deliveryId } });
    if (!delivery) return;

    delivery.status = WebhookEventStatus.RETRYING;
    delivery.attempt++;
    await this.webhookDeliveryRepo.save(delivery);

    try {
      const headers = { 'Content-Type': 'application/json', ...endpoint.headers };
      if (endpoint.secret?.hmac) {
        const signature = crypto
          .createHmac('sha256', endpoint.secret.hmac)
          .update(JSON.stringify(delivery.payload))
          .digest('hex');
        headers['X-Signature'] = signature;
      }
      headers['X-Event-Type'] = delivery.event_type;
      headers['X-Delivery-ID'] = delivery.id;

      const response = await firstValueFrom(
        this.httpService.post(endpoint.url, delivery.payload, { headers, timeout: 10000 }),
      );

      delivery.status = WebhookEventStatus.DELIVERED;
      delivery.http_status = response.status;
      delivery.response_body = JSON.stringify(response.data).substring(0, 10000);
      delivery.delivered_at = new Date();
      endpoint.consecutive_failures = 0;
      endpoint.last_triggered_at = new Date();
      await this.webhookEndpointRepo.save(endpoint);
    } catch (error) {
      delivery.status = WebhookEventStatus.FAILED;
      delivery.http_status = error.response?.status || 0;
      delivery.response_body = error.message;
      delivery.next_retry_at = new Date(Date.now() + Math.min(delivery.attempt * 60000, 3600000));
      endpoint.consecutive_failures++;
      endpoint.last_error = error.message;
      if (endpoint.consecutive_failures >= 5) endpoint.status = 'failed';
      await this.webhookEndpointRepo.save(endpoint);
    }

    await this.webhookDeliveryRepo.save(delivery);
  }

  private matchFilter(filter: Record<string, any>, payload: Record<string, any>): boolean {
    for (const [key, value] of Object.entries(filter)) {
      const payloadValue = key.split('.').reduce((obj, k) => obj?.[k], payload);
      if (payloadValue !== value) return false;
    }
    return true;
  }

  // ==================== ANALYTICS ====================

  @Cron(CronExpression.EVERY_HOUR)
  async aggregateAnalytics(): Promise<void> {
    const now = new Date();
    const hourAgo = new Date(now.getTime() - 60 * 60 * 1000);

    const logs = await this.usageLogRepo
      .createQueryBuilder('l')
      .where('l.created_at >= :from', { from: hourAgo })
      .andWhere('l.created_at < :to', { to: now })
      .getMany();

    // Group by organization, product, date
    const grouped = new Map<string, ApiUsageLog[]>();
    for (const log of logs) {
      const dateStr = log.created_at.toISOString().split('T')[0];
      const key = `${log.organization_id}|${log.api_product_id || 'unknown'}|${dateStr}`;
      if (!grouped.has(key)) grouped.set(key, []);
      grouped.get(key)!.push(log);
    }

    for (const [key, groupLogs] of grouped) {
      const [orgId, productId, dateStr] = key.split('|');
      const date = new Date(dateStr);

      const total = groupLogs.length;
      const successful = groupLogs.filter((l) => !l.is_error).length;
      const failed = total - successful;
      const responseTimes = groupLogs.map((l) => l.response_time_ms).sort((a, b) => a - b);

      const avgResponseTime = responseTimes.reduce((a, b) => a + b, 0) / total;
      const p50 = responseTimes[Math.floor(total * 0.5)];
      const p95 = responseTimes[Math.floor(total * 0.95)];
      const p99 = responseTimes[Math.floor(total * 0.99)];

      const byEndpoint: Record<string, number> = {};
      const byStatusCode: Record<string, number> = {};
      const byConsumer: Record<string, number> = {};

      for (const log of groupLogs) {
        byEndpoint[log.endpoint] = (byEndpoint[log.endpoint] || 0) + 1;
        byStatusCode[log.status_code] = (byStatusCode[log.status_code] || 0) + 1;
        byConsumer[log.api_key_id] = (byConsumer[log.api_key_id] || 0) + 1;
      }

      const analyticsValues = {
          organization_id: orgId,
          api_product_id: productId !== 'unknown' ? productId : null,
          date,
          total_requests: total,
          successful_requests: successful,
          failed_requests: failed,
          avg_response_time_ms: avgResponseTime,
          p50_response_time_ms: p50,
          p95_response_time_ms: p95,
          p99_response_time_ms: p99,
          total_bandwidth_bytes: groupLogs.reduce((sum, l) => sum + (l.request_size_bytes || 0) + (l.response_size_bytes || 0), 0),
          by_endpoint: byEndpoint,
          by_status_code: byStatusCode,
          by_consumer: byConsumer,
        };
      const existing = await this.analyticsRepo.findOne({
        where: {
          organization_id: orgId,
          api_product_id: productId !== 'unknown' ? productId : null,
          date,
        },
      });
      await this.analyticsRepo.save(
        existing
          ? Object.assign(existing, analyticsValues)
          : this.analyticsRepo.create(analyticsValues),
      );
    }
  }

  async getAnalytics(
    organizationId: string,
    filters?: { apiProductId?: string; fromDate?: Date; toDate?: Date },
  ): Promise<ApiAnalytics[]> {
    const qb = this.analyticsRepo.createQueryBuilder('a').where('a.organization_id = :orgId', { orgId: organizationId });

    if (filters?.apiProductId) qb.andWhere('a.api_product_id = :apiProductId', { apiProductId: filters.apiProductId });
    if (filters?.fromDate) qb.andWhere('a.date >= :fromDate', { fromDate: filters.fromDate });
    if (filters?.toDate) qb.andWhere('a.date <= :toDate', { toDate: filters.toDate });

    return qb.orderBy('a.date', 'DESC').getMany();
  }

  // ==================== UTILITIES ====================

  private async validateOrgAccess(userId: string, organization_id: string): Promise<void> {
    const user = await this.userRepo.findOne({ where: { id: userId } });
    if (!user || user.organization_id !== organization_id) {
      throw new ForbiddenException('Access denied to organization');
    }
  }
}
