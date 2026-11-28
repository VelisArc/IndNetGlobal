import {
  Injectable,
  Logger,
  BadRequestException,
  NotFoundException,
  ForbiddenException,
  Inject,
  forwardRef,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource, In, Between, Like, ILike } from 'typeorm';
import { Cron, CronExpression } from '@nestjs/schedule';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { ConfigService } from '@nestjs/config';
import * as crypto from 'crypto';

import {
  ApiProductEntity,
  ApiProductStatus,
  ApiProductVisibility,
  MonetizationModel,
  BillingInterval,
} from '../entities/api-marketplace.entity';
import {
  ApiProductVersionEntity,
  ApiVersionStatus,
} from '../entities/api-marketplace.entity';
import {
  ApiDeveloperEntity,
  DeveloperStatus,
} from '../entities/api-marketplace.entity';
import {
  ApiApplicationEntity,
  ApplicationStatus,
} from '../entities/api-marketplace.entity';
import {
  ApiKeyEntity,
} from '../entities/api-marketplace.entity';
import {
  ApiSubscriptionEntity,
  SubscriptionStatus,
} from '../entities/api-marketplace.entity';
import {
  ApiUsageRecordEntity,
} from '../entities/api-marketplace.entity';
import {
  ApiInvoiceEntity,
} from '../entities/api-marketplace.entity';
import {
  ApiAnalyticsEntity,
} from '../entities/api-marketplace.entity';
import {
  ApiMarketplaceCategoryEntity,
} from '../entities/api-marketplace.entity';
import {
  ApiReviewEntity,
} from '../entities/api-marketplace.entity';

import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { AuditService } from '../../audit/audit.service';
import { CacheService } from '../../cache/cache.service';
import { AiMlService } from '../../ai-ml/ai-ml.service';
import { NotificationsService } from '../../notifications/notifications.service';

interface ApiKeyGenerationResult {
  key: string;
  keyHash: string;
  keyPrefix: string;
}

@Injectable()
export class ApiMarketplaceService {
  private readonly logger = new Logger(ApiMarketplaceService.name);
  private readonly KEY_PREFIX = 'indnet';
  private readonly KEY_LENGTH = 32;

  constructor(
    @InjectRepository(ApiProductEntity)
    private readonly productRepository: Repository<ApiProductEntity>,
    @InjectRepository(ApiProductVersionEntity)
    private readonly versionRepository: Repository<ApiProductVersionEntity>,
    @InjectRepository(ApiDeveloperEntity)
    private readonly developerRepository: Repository<ApiDeveloperEntity>,
    @InjectRepository(ApiApplicationEntity)
    private readonly applicationRepository: Repository<ApiApplicationEntity>,
    @InjectRepository(ApiKeyEntity)
    private readonly keyRepository: Repository<ApiKeyEntity>,
    @InjectRepository(ApiSubscriptionEntity)
    private readonly subscriptionRepository: Repository<ApiSubscriptionEntity>,
    @InjectRepository(ApiUsageRecordEntity)
    private readonly usageRepository: Repository<ApiUsageRecordEntity>,
    @InjectRepository(ApiInvoiceEntity)
    private readonly invoiceRepository: Repository<ApiInvoiceEntity>,
    @InjectRepository(ApiAnalyticsEntity)
    private readonly analyticsRepository: Repository<ApiAnalyticsEntity>,
    @InjectRepository(ApiMarketplaceCategoryEntity)
    private readonly categoryRepository: Repository<ApiMarketplaceCategoryEntity>,
    @InjectRepository(ApiReviewEntity)
    private readonly reviewRepository: Repository<ApiReviewEntity>,
    @InjectRepository(Organization)
    private readonly organizationRepository: Repository<Organization>,
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
    private readonly dataSource: DataSource,
    private readonly eventEmitter: EventEmitter2,
    private readonly configService: ConfigService,
    private readonly auditService: AuditService,
    private readonly cacheService: CacheService,
    @Inject(forwardRef(() => AiMlService))
    private readonly aiMlService: AiMlService,
    @Inject(forwardRef(() => NotificationsService))
    private readonly notificationsService: NotificationsService,
  ) {}

  // ==================== PRODUCT METHODS ====================

  async createProduct(
    organizationId: string,
    userId: string,
    data: {
      key: string;
      name: string;
      description?: string;
      longDescription?: string;
      visibility?: ApiProductVisibility;
      monetizationModel?: MonetizationModel;
      categories?: string[];
      tags?: string[];
      pricing?: any;
      technicalSpecs?: any;
      sla?: any;
      governance?: any;
      metadata?: Record<string, any>;
    },
  ): Promise<ApiProductEntity> {
    const organization = await this.organizationRepository.findOneByOrFail({ id: organizationId });
    const user = await this.userRepository.findOneByOrFail({ id: userId });

    const existing = await this.productRepository.findOne({
      where: { organizationId, key: data.key },
    });
    if (existing) {
      throw new BadRequestException(`Product with key '${data.key}' already exists`);
    }

    const product = this.productRepository.create({
      ...data,
      organization,
      createdBy: user,
      updatedBy: user,
      status: ApiProductStatus.DRAFT,
      visibility: data.visibility || ApiProductVisibility.PRIVATE,
      monetizationModel: data.monetizationModel || MonetizationModel.FREE,
    });

    const savedProduct = await this.productRepository.save(product);

    await this.auditService.log({
      organization_id: organizationId,
      userId,
      action: 'API_PRODUCT_CREATED',
      resourceType: 'api_product',
      resourceId: savedProduct.id,
      metadata: { key: savedProduct.key, name: savedProduct.name },
    });

    this.eventEmitter.emit('api.product.created', { product: savedProduct, userId });

    return savedProduct;
  }

  async publishProduct(
    organizationId: string,
    userId: string,
    productId: string,
    version: string,
  ): Promise<ApiProductEntity> {
    const product = await this.getProduct(organizationId, productId);

    if (product.status === ApiProductStatus.PUBLISHED) {
      throw new BadRequestException('Product is already published');
    }

    // Validate product is ready for publishing
    await this.validateProductForPublishing(product);

    // Create version
    await this.createVersion(productId, userId, {
      version,
      changelog: [{ type: 'added', description: 'Initial release', breakingChange: false }],
      releaseDate: new Date(),
    });

    product.status = ApiProductStatus.PUBLISHED;
    product.publishedAt = new Date();
    product.updatedBy = await this.userRepository.findOneByOrFail({ id: userId });
    const savedProduct = await this.productRepository.save(product);

    await this.auditService.log({
      organization_id: organizationId,
      userId,
      action: 'API_PRODUCT_PUBLISHED',
      resourceType: 'api_product',
      resourceId: productId,
      metadata: { version },
    });

    this.eventEmitter.emit('api.product.published', { product: savedProduct, version, userId });

    return savedProduct;
  }

  async getProduct(organizationId: string, productId: string): Promise<ApiProductEntity> {
    const product = await this.productRepository.findOne({
      where: { id: productId, organizationId },
      relations: ['organization', 'createdBy', 'updatedBy', 'versions'],
    });

    if (!product) {
      throw new NotFoundException('Product not found');
    }

    return product;
  }

  async getProducts(organizationId: string, query: {
    status?: ApiProductStatus;
    visibility?: ApiProductVisibility;
    search?: string;
    category?: string;
    page?: number;
    limit?: number;
  }): Promise<{ data: ApiProductEntity[]; total: number }> {
    const qb = this.productRepository
      .createQueryBuilder('product')
      .leftJoinAndSelect('product.organization', 'organization')
      .where('product.organization_id = :organizationId', { organizationId });

    if (query.status) {
      qb.andWhere('product.status = :status', { status: query.status });
    }

    if (query.visibility) {
      qb.andWhere('product.visibility = :visibility', { visibility: query.visibility });
    }

    if (query.search) {
      qb.andWhere('(product.name ILIKE :search OR product.key ILIKE :search OR product.description ILIKE :search)', {
        search: `%${query.search}%`,
      });
    }

    if (query.category) {
      qb.andWhere('product.categories @> :category', {
        category: JSON.stringify([query.category]),
      });
    }

    const total = await qb.getCount();
    const page = Math.max(1, query.page || 1);
    const limit = Math.min(100, Math.max(1, query.limit || 20));

    qb.orderBy('product.createdAt', 'DESC')
      .skip((page - 1) * limit)
      .take(limit);

    const data = await qb.getMany();

    return { data, total };
  }

  async createVersion(
    productId: string,
    userId: string,
    data: {
      version: string;
      changelog: any[];
      specification?: string;
      deprecatedEndpoints?: string[];
      migrationGuide?: string;
      releaseDate?: Date;
      deprecationDate?: Date;
      sunsetDate?: Date;
    },
  ): Promise<ApiProductVersionEntity> {
    const product = await this.productRepository.findOneByOrFail({ id: productId });
    const user = await this.userRepository.findOneByOrFail({ id: userId });

    const existing = await this.versionRepository.findOne({
      where: { productId, version: data.version },
    });
    if (existing) {
      throw new BadRequestException(`Version ${data.version} already exists`);
    }

    const version = this.versionRepository.create({
      ...data,
      productId,
      product,
      createdById: user.id,
      createdBy: user,
      status: ApiVersionStatus.DRAFT,
    });

    const savedVersion = await this.versionRepository.save(version);

    return savedVersion;
  }

  private async validateProductForPublishing(product: ApiProductEntity): Promise<void> {
    if (!product.technicalSpecs?.baseUrl) {
      throw new BadRequestException('Product must have a base URL');
    }
    if (!product.technicalSpecs?.apiSpecification) {
      throw new BadRequestException('Product must have an API specification');
    }
    if (product.monetizationModel !== MonetizationModel.FREE && !product.pricing?.plans?.length) {
      throw new BadRequestException('Paid products must have at least one pricing plan');
    }
  }

  // ==================== DEVELOPER METHODS ====================

  async registerDeveloper(
    organizationId: string,
    userId: string,
    data: {
      email: string;
      firstName?: string;
      lastName?: string;
      companyName?: string;
      website?: string;
      bio?: string;
    },
  ): Promise<ApiDeveloperEntity> {
    const organization = await this.organizationRepository.findOneByOrFail({ id: organizationId });
    const user = await this.userRepository.findOneByOrFail({ id: userId });

    const existing = await this.developerRepository.findOne({
      where: { organizationId, email: data.email },
    });
    if (existing) {
      throw new BadRequestException('Developer with this email already exists');
    }

    const developer = this.developerRepository.create({
      ...data,
      organization,
      invitedById: user.id,
      invitedBy: user,
      status: DeveloperStatus.PENDING,
      preferences: {
        newsletter: true,
        productUpdates: true,
        marketingEmails: false,
        language: 'en',
        timezone: 'UTC',
      },
    });

    const savedDeveloper = await this.developerRepository.save(developer);

    await this.auditService.log({
      organization_id: organizationId,
      userId,
      action: 'API_DEVELOPER_REGISTERED',
      resourceType: 'api_developer',
      resourceId: savedDeveloper.id,
      metadata: { email: savedDeveloper.email },
    });

    this.eventEmitter.emit('api.developer.registered', { developer: savedDeveloper, userId });

    return savedDeveloper;
  }

  async approveDeveloper(
    organizationId: string,
    userId: string,
    developerId: string,
  ): Promise<ApiDeveloperEntity> {
    const developer = await this.developerRepository.findOne({
      where: { id: developerId, organizationId },
    });

    if (!developer) {
      throw new NotFoundException('Developer not found');
    }

    developer.status = DeveloperStatus.ACTIVE;
    developer.approvedBy = await this.userRepository.findOneByOrFail({ id: userId });
    developer.approvedAt = new Date();
    const savedDeveloper = await this.developerRepository.save(developer);

    await this.notificationsService.send({
      channel: 'email',
      config: { to: developer.email },
      template: 'developer-approved',
      data: { developerName: `${developer.firstName} ${developer.lastName}` },
    });

    await this.auditService.log({
      organization_id: organizationId,
      userId,
      action: 'API_DEVELOPER_APPROVED',
      resourceType: 'api_developer',
      resourceId: developerId,
    });

    this.eventEmitter.emit('api.developer.approved', { developer: savedDeveloper, userId });

    return savedDeveloper;
  }

  // ==================== APPLICATION METHODS ====================

  async createApplication(
    organizationId: string,
    developerId: string,
    data: {
      productId: string;
      name: string;
      description?: string;
      useCase?: string;
      intendedUse?: any;
    },
  ): Promise<ApiApplicationEntity> {
    const organization = await this.organizationRepository.findOneByOrFail({ id: organizationId });
    const developer = await this.developerRepository.findOne({
      where: { id: developerId, organizationId },
    });

    if (!developer) {
      throw new NotFoundException('Developer not found');
    }

    const product = await this.productRepository.findOne({
      where: { id: data.productId, organizationId },
    });

    if (!product) {
      throw new NotFoundException('Product not found');
    }

    if (product.governance?.approvalRequired) {
      // Application requires approval
    }

    const application = this.applicationRepository.create({
      ...data,
      organizationId,
      developerId,
      productId: data.productId,
      status: product.governance?.approvalRequired ? ApplicationStatus.SUBMITTED : ApplicationStatus.APPROVED,
      submittedAt: product.governance?.approvalRequired ? new Date() : null,
    });

    const savedApplication = await this.applicationRepository.save(application);

    // If auto-approved, create subscription
    if (application.status === ApplicationStatus.APPROVED) {
      await this.createSubscriptionForApplication(savedApplication.id, developerId);
    }

    await this.auditService.log({
      organization_id: organizationId,
      userId: developerId,
      action: 'API_APPLICATION_CREATED',
      resourceType: 'api_application',
      resourceId: savedApplication.id,
      metadata: { productId: data.productId, status: application.status },
    });

    if (application.status === ApplicationStatus.SUBMITTED) {
      // Notify approvers
      if (product.governance?.approvers) {
        for (const approverId of product.governance.approvers) {
          await this.notificationsService.send({
            channel: 'in_app',
            config: { userId: approverId },
            template: 'api-application-review',
            data: { applicationName: application.name, productName: product.name },
          });
        }
      }
    }

    return savedApplication;
  }

  async reviewApplication(
    organizationId: string,
    userId: string,
    applicationId: string,
    data: {
      decision: 'approved' | 'rejected' | 'request_changes';
      notes: string;
      conditions?: string[];
    },
  ): Promise<ApiApplicationEntity> {
    const application = await this.applicationRepository.findOne({
      where: { id: applicationId, organizationId },
      relations: ['product', 'developer'],
    });

    if (!application) {
      throw new NotFoundException('Application not found');
    }

    application.status = data.decision === 'approved'
      ? ApplicationStatus.APPROVED
      : data.decision === 'rejected'
        ? ApplicationStatus.REJECTED
        : ApplicationStatus.UNDER_REVIEW;
    application.review = {
      reviewedBy: userId,
      reviewedAt: new Date().toISOString(),
      decision: data.decision,
      notes: data.notes,
      conditions: data.conditions,
    };
    application.updatedBy = await this.userRepository.findOneByOrFail({ id: userId });

    const savedApplication = await this.applicationRepository.save(application);

    if (data.decision === 'approved') {
      await this.createSubscriptionForApplication(applicationId, application.developerId);
    }

    // Notify developer
    await this.notificationsService.send({
      channel: 'email',
      config: { to: application.developer.email },
      template: data.decision === 'approved' ? 'api-application-approved' : 'api-application-rejected',
      data: { applicationName: application.name, productName: application.product.name, notes: data.notes },
    });

    await this.auditService.log({
      organization_id: organizationId,
      userId,
      action: 'API_APPLICATION_REVIEWED',
      resourceType: 'api_application',
      resourceId: applicationId,
      metadata: { decision: data.decision },
    });

    return savedApplication;
  }

  private async createSubscriptionForApplication(applicationId: string, developerId: string): Promise<void> {
    const application = await this.applicationRepository.findOneByOrFail({ id: applicationId });
    const product = await this.productRepository.findOneByOrFail({ id: application.productId });

    const existingSubscription = await this.subscriptionRepository.findOne({
      where: {
        organizationId: application.organizationId,
        applicationId,
        status: In([SubscriptionStatus.ACTIVE, SubscriptionStatus.TRIAL]),
      },
    });
    if (existingSubscription) return;

    // Default to first plan or free plan
    const plan = product.pricing?.plans?.find(p => p.price === 0) || product.pricing?.plans?.[0];

    if (!plan) {
      this.logger.warn(`No pricing plan found for product ${product.id}`);
      return;
    }

    const subscription = this.subscriptionRepository.create({
      organizationId: application.organizationId,
      developerId,
      productId: application.productId,
      applicationId,
      planId: plan.id,
      status: plan.trialDays ? SubscriptionStatus.TRIAL : SubscriptionStatus.ACTIVE,
      currentPeriod: {
        start: new Date().toISOString(),
        end: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(),
      },
      usage: { currentPeriod: {}, lifetime: {}, overage: {} },
      trial: plan.trialDays ? {
        start: new Date().toISOString(),
        end: new Date(Date.now() + plan.trialDays * 24 * 60 * 60 * 1000).toISOString(),
        isActive: true,
      } : null,
      billing: {
        currency: product.pricing?.currency || 'USD',
        autoRenew: true,
        nextBillingDate: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(),
      },
    });

    await this.subscriptionRepository.save(subscription);
  }

  // ==================== API KEY METHODS ====================

  async generateApiKey(
    organizationId: string,
    developerId: string,
    data: {
      name: string;
      applicationId?: string;
      scopes?: string[];
      rateLimits?: any;
      allowedIps?: string[];
      allowedReferrers?: string[];
      expiresAt?: Date;
    },
  ): Promise<{ key: string; keyEntity: ApiKeyEntity }> {
    const organization = await this.organizationRepository.findOneByOrFail({ id: organizationId });
    const developer = await this.developerRepository.findOne({
      where: { id: developerId, organizationId },
    });

    if (!developer) {
      throw new NotFoundException('Developer not found');
    }

    if (data.applicationId) {
      const application = await this.applicationRepository.findOne({
        where: { id: data.applicationId, organizationId, developerId },
      });
      if (!application) {
        throw new NotFoundException('Application not found');
      }
    }

    const { key, keyHash, keyPrefix } = this.generateKey();

    const apiKey = this.keyRepository.create({
      organizationId,
      developerId,
      applicationId: data.applicationId,
      name: data.name,
      keyHash,
      keyPrefix,
      scopes: data.scopes || [],
      rateLimits: data.rateLimits || {
        requestsPerMinute: 60,
        requestsPerHour: 1000,
        requestsPerDay: 10000,
      },
      allowedIps: data.allowedIps || [],
      allowedReferrers: data.allowedReferrers || [],
      isActive: true,
      expiresAt: data.expiresAt,
    });

    const savedKey = await this.keyRepository.save(apiKey);

    await this.auditService.log({
      organization_id: organizationId,
      userId: developerId,
      action: 'API_KEY_GENERATED',
      resourceType: 'api_key',
      resourceId: savedKey.id,
      metadata: { name: data.name, applicationId: data.applicationId },
    });

    this.eventEmitter.emit('api.key.generated', { key: savedKey, developerId });

    return { key, keyEntity: savedKey };
  }

  private generateKey(): ApiKeyGenerationResult {
    const randomBytes = crypto.randomBytes(this.KEY_LENGTH);
    const key = `${this.KEY_PREFIX}_${randomBytes.toString('base64url')}`;
    const keyHash = crypto.createHash('sha256').update(key).digest('hex');
    const keyPrefix = key.substring(0, 12);

    return { key, keyHash, keyPrefix };
  }

  async validateApiKey(key: string): Promise<{ valid: boolean; apiKey?: ApiKeyEntity; subscription?: ApiSubscriptionEntity }> {
    const keyHash = crypto.createHash('sha256').update(key).digest('hex');
    const keyPrefix = key.substring(0, 12);

    const apiKey = await this.keyRepository.findOne({
      where: { keyPrefix, keyHash, isActive: true },
      relations: ['developer', 'application', 'application.product'],
    });

    if (!apiKey) {
      return { valid: false };
    }

    if (apiKey.expiresAt && new Date(apiKey.expiresAt) < new Date()) {
      return { valid: false };
    }

    // Check subscription status
    let subscription: ApiSubscriptionEntity | undefined;
    if (apiKey.applicationId) {
      subscription = await this.subscriptionRepository.findOne({
        where: { applicationId: apiKey.applicationId, organizationId: apiKey.organizationId, status: In([SubscriptionStatus.ACTIVE, SubscriptionStatus.TRIAL]) },
      });
    } else {
      subscription = await this.subscriptionRepository.findOne({
        where: { developerId: apiKey.developerId, organizationId: apiKey.organizationId, status: In([SubscriptionStatus.ACTIVE, SubscriptionStatus.TRIAL]) },
      });
    }

    if (!subscription) {
      return { valid: false };
    }

    // Update last used
    apiKey.lastUsedAt = new Date();
    await this.keyRepository.save(apiKey);

    return { valid: true, apiKey, subscription };
  }

  async revokeApiKey(
    organizationId: string,
    userId: string,
    keyId: string,
    reason?: string,
  ): Promise<ApiKeyEntity> {
    const apiKey = await this.keyRepository.findOne({
      where: { id: keyId, organizationId },
    });

    if (!apiKey) {
      throw new NotFoundException('API key not found');
    }

    apiKey.isActive = false;
    apiKey.revokedAt = new Date();
    apiKey.revocationReason = reason;
    const savedKey = await this.keyRepository.save(apiKey);

    await this.auditService.log({
      organization_id: organizationId,
      userId,
      action: 'API_KEY_REVOKED',
      resourceType: 'api_key',
      resourceId: keyId,
      metadata: { reason },
    });

    this.eventEmitter.emit('api.key.revoked', { key: savedKey, reason });

    return savedKey;
  }

  // ==================== USAGE & BILLING ====================

  async recordUsage(
    organizationId: string,
    subscriptionId: string,
    apiKeyId: string,
    data: {
      endpoint: string;
      method: string;
      statusCode: number;
      responseTimeMs: number;
      requestSizeBytes: number;
      responseSizeBytes: number;
      metadata?: any;
    },
  ): Promise<ApiUsageRecordEntity> {
    const subscription = await this.subscriptionRepository.findOne({
      where: { id: subscriptionId, organizationId },
    });

    if (!subscription) {
      throw new NotFoundException('Subscription not found');
    }

    const usage = this.usageRepository.create({
      subscriptionId,
      organizationId,
      apiKeyId,
      ...data,
    });

    const savedUsage = await this.usageRepository.save(usage);

    // Update subscription usage counters
    subscription.usage = {
      currentPeriod: subscription.usage?.currentPeriod || {},
      lifetime: subscription.usage?.lifetime || {},
      overage: subscription.usage?.overage || {},
    };
    subscription.usage.currentPeriod[data.endpoint] = (subscription.usage.currentPeriod[data.endpoint] || 0) + 1;
    subscription.usage.lifetime[data.endpoint] = (subscription.usage.lifetime[data.endpoint] || 0) + 1;
    await this.subscriptionRepository.save(subscription);

    // Emit usage event for real-time analytics
    this.eventEmitter.emit('api.usage.recorded', { usage: savedUsage, subscription });

    return savedUsage;
  }

  async checkRateLimit(
    subscriptionId: string,
    endpoint: string,
    limitConfig: { requests: number; window: string },
  ): Promise<{ allowed: boolean; remaining: number; resetAt: Date }> {
    const windowMs = this.parseWindow(limitConfig.window);
    const windowStart = new Date(Date.now() - windowMs);

    const count = await this.usageRepository
      .createQueryBuilder('usage')
       .where('usage.subscriptionId = :subscriptionId', { subscriptionId })
      .andWhere('usage.timestamp >= :windowStart', { windowStart })
      .andWhere('usage.endpoint = :endpoint', { endpoint })
      .getCount();

    const remaining = Math.max(0, limitConfig.requests - count);
    const resetAt = new Date(Date.now() + windowMs);

    return {
      allowed: count < limitConfig.requests,
      remaining,
      resetAt,
    };
  }

  private parseWindow(window: string): number {
    const match = window.match(/^(\d+)(s|m|h|d)$/);
    if (!match) return 60000; // Default 1 minute

    const value = parseInt(match[1], 10);
    const unit = match[2];

    switch (unit) {
      case 's': return value * 1000;
      case 'm': return value * 60 * 1000;
      case 'h': return value * 60 * 60 * 1000;
      case 'd': return value * 24 * 60 * 60 * 1000;
      default: return 60000;
    }
  }

  @Cron(CronExpression.EVERY_DAY_AT_2AM)
  async generateInvoices(): Promise<void> {
    const activeSubscriptions = await this.subscriptionRepository.find({
      where: { status: In([SubscriptionStatus.ACTIVE, SubscriptionStatus.TRIAL]) },
    });

    for (const subscription of activeSubscriptions) {
      try {
        await this.generateInvoiceForSubscription(subscription.id);
      } catch (error) {
        this.logger.error(`Invoice generation failed for subscription ${subscription.id}: ${error.message}`);
      }
    }
  }

  private async generateInvoiceForSubscription(subscriptionId: string): Promise<void> {
    const subscription = await this.subscriptionRepository.findOne({
      where: { id: subscriptionId },
      relations: ['product', 'developer'],
    });

    if (!subscription || !subscription.planId) return;

    // Calculate usage-based charges
    // In production, this would be more complex
    const invoice = this.invoiceRepository.create({
      organizationId: subscription.organizationId,
      subscriptionId,
      invoiceNumber: `INV-${subscriptionId.substring(0, 8)}-${Date.now()}`,
      status: 'pending',
      subtotal: 0,
      tax: 0,
      total: 0,
      currency: subscription.billing?.currency || 'USD',
      lineItems: [],
      periodStart: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000),
      periodEnd: new Date(),
      dueDate: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
    });

    await this.invoiceRepository.save(invoice);
  }

  @Cron(CronExpression.EVERY_HOUR)
  async aggregateAnalytics(): Promise<void> {
    const hourAgo = new Date(Date.now() - 60 * 60 * 1000);

    const usageStats = await this.usageRepository
      .createQueryBuilder('usage')
      .select('usage.organization_id', 'organizationId')
      .addSelect('usage.subscription_id', 'subscriptionId')
      .addSelect('COUNT(*)', 'totalRequests')
      .addSelect('SUM(CASE WHEN usage.status_code < 400 THEN 1 ELSE 0 END)', 'successfulRequests')
      .addSelect('SUM(CASE WHEN usage.status_code >= 400 THEN 1 ELSE 0 END)', 'failedRequests')
      .addSelect('COUNT(DISTINCT usage.api_key_id)', 'uniqueConsumers')
      .addSelect('SUM(usage.response_size_bytes + usage.request_size_bytes)', 'totalBandwidth')
      .addSelect('AVG(usage.response_time_ms)', 'avgResponseTime')
      .addSelect('PERCENTILE_CONT(0.5) WITHIN GROUP (ORDER BY usage.response_time_ms)', 'p50ResponseTime')
      .addSelect('PERCENTILE_CONT(0.95) WITHIN GROUP (ORDER BY usage.response_time_ms)', 'p95ResponseTime')
      .addSelect('PERCENTILE_CONT(0.99) WITHIN GROUP (ORDER BY usage.response_time_ms)', 'p99ResponseTime')
      .where('usage.timestamp >= :hourAgo', { hourAgo })
      .groupBy('usage.organization_id, usage.subscription_id')
      .getRawMany();

    for (const stat of usageStats) {
      const analytics = this.analyticsRepository.create({
        organizationId: stat.organizationId,
        subscriptionId: stat.subscriptionId,
        date: new Date(),
        totalRequests: parseInt(stat.totalRequests, 10),
        successfulRequests: parseInt(stat.successfulRequests, 10),
        failedRequests: parseInt(stat.failedRequests, 10),
        uniqueConsumers: parseInt(stat.uniqueConsumers, 10),
        totalBandwidthBytes: parseInt(stat.totalBandwidth, 10),
        avgResponseTimeMs: parseFloat(stat.avgResponseTime || '0'),
        p50ResponseTimeMs: parseFloat(stat.p50ResponseTime || '0'),
        p95ResponseTimeMs: parseFloat(stat.p95ResponseTime || '0'),
        p99ResponseTimeMs: parseFloat(stat.p99ResponseTime || '0'),
        errorRate: stat.totalRequests > 0 ? (parseInt(stat.failedRequests, 10) / parseInt(stat.totalRequests, 10)) * 100 : 0,
        availability: 99.9, // Would calculate from uptime monitoring
        revenue: 0, // Would calculate from billing
      });

      await this.analyticsRepository
        .createQueryBuilder()
        .insert()
        .into(ApiAnalyticsEntity)
        .values(analytics)
        .onConflict('(organization_id, subscription_id, date) DO UPDATE SET total_requests = EXCLUDED.total_requests, successful_requests = EXCLUDED.successful_requests, failed_requests = EXCLUDED.failed_requests, unique_consumers = EXCLUDED.unique_consumers, total_bandwidth_bytes = EXCLUDED.total_bandwidth_bytes, avg_response_time_ms = EXCLUDED.avg_response_time_ms, p50_response_time_ms = EXCLUDED.p50_response_time_ms, p95_response_time_ms = EXCLUDED.p95_response_time_ms, p99_response_time_ms = EXCLUDED.p99_response_time_ms, error_rate = EXCLUDED.error_rate, availability = EXCLUDED.availability, revenue = EXCLUDED.revenue')
        .execute();
    }
  }

  // ==================== CATEGORY & REVIEW METHODS ====================

  async createCategory(
    organizationId: string,
    userId: string,
    data: {
      key: string;
      name: string;
      description?: string;
      parentId?: string;
      iconUrl?: string;
    },
  ): Promise<ApiMarketplaceCategoryEntity> {
    const organization = await this.organizationRepository.findOneByOrFail({ id: organizationId });
    const user = await this.userRepository.findOneByOrFail({ id: userId });

    const existing = await this.categoryRepository.findOne({
      where: { organizationId, key: data.key },
    });
    if (existing) {
      throw new BadRequestException(`Category with key '${data.key}' already exists`);
    }

    let level = 0;
    if (data.parentId) {
      const parent = await this.categoryRepository.findOneByOrFail({ id: data.parentId });
      level = parent.level + 1;
    }

    const category = this.categoryRepository.create({
      ...data,
      organizationId,
      level,
      createdById: user.id,
      updatedById: user.id,
    });

    return this.categoryRepository.save(category);
  }

  async createReview(
    organizationId: string,
    developerId: string,
    data: {
      productId: string;
      rating: number;
      title?: string;
      content?: string;
      pros?: string[];
      cons?: string[];
    },
  ): Promise<ApiReviewEntity> {
    const organization = await this.organizationRepository.findOneByOrFail({ id: organizationId });
    const developer = await this.developerRepository.findOne({
      where: { id: developerId, organizationId },
    });

    if (!developer) {
      throw new NotFoundException('Developer not found');
    }

    const product = await this.productRepository.findOne({
      where: { id: data.productId, organizationId },
    });

    if (!product) {
      throw new NotFoundException('Product not found');
    }

    // Check if developer has active subscription to this product
    const subscription = await this.subscriptionRepository.findOne({
      where: { developerId, productId: data.productId, organizationId, status: In([SubscriptionStatus.ACTIVE, SubscriptionStatus.TRIAL]) },
    });

    if (!subscription) {
      throw new ForbiddenException('Only active subscribers can review products');
    }

    const existing = await this.reviewRepository.findOne({
      where: { organizationId, productId: data.productId, developerId },
    });
    if (existing) {
      throw new BadRequestException('You have already reviewed this product');
    }

    const review = this.reviewRepository.create({
      ...data,
      organizationId,
      developerId,
      isVerified: true, // Verified because they have active subscription
    });

    return this.reviewRepository.save(review);
  }
}
