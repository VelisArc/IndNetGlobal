import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
  ConflictException,
} from '@nestjs/common';
import { InjectRepository, InjectDataSource } from '@nestjs/typeorm';
import { Repository, DataSource, In, Between } from 'typeorm';
import {
  ApiProduct,
  ApiProductStatus,
  ApiProductVisibility,
  ApiVersion,
  ApiSubscription,
  ApiKey,
  ApiDocumentation,
  ApiReview,
  ApiChangelog,
} from '../entities/api-product.entity';
import {
  CreateApiProductDto,
  UpdateApiProductDto,
  CreateApiVersionDto,
  CreateSubscriptionDto,
  CreateApiKeyDto,
  CreateDocumentationDto,
  CreateReviewDto,
  CreateChangelogDto,
} from '../dto/api-product.dto';
import { AuditService } from '../../audit/audit.service';
import { NotificationService } from '../../notifications/services/notification.service';
import * as crypto from 'crypto';

interface ApiProductFilters {
  organizationId?: string;
  status?: ApiProductStatus;
  visibility?: ApiProductVisibility;
  category?: string;
  search?: string;
  page?: number;
  limit?: number;
  sortBy?: string;
  sortOrder?: 'ASC' | 'DESC';
}

@Injectable()
export class ApiProductService {
  private readonly logger = new Logger(ApiProductService.name);
  private readonly KEY_PREFIX = 'indnet';
  private readonly KEY_LENGTH = 32;

  constructor(
    @InjectRepository(ApiProduct)
    private readonly apiProductRepo: Repository<ApiProduct>,
    @InjectRepository(ApiVersion)
    private readonly apiVersionRepo: Repository<ApiVersion>,
    @InjectRepository(ApiSubscription)
    private readonly subscriptionRepo: Repository<ApiSubscription>,
    @InjectRepository(ApiKey)
    private readonly apiKeyRepo: Repository<ApiKey>,
    @InjectRepository(ApiDocumentation)
    private readonly documentationRepo: Repository<ApiDocumentation>,
    @InjectRepository(ApiReview)
    private readonly reviewRepo: Repository<ApiReview>,
    @InjectRepository(ApiChangelog)
    private readonly changelogRepo: Repository<ApiChangelog>,
    @InjectDataSource() private readonly ds: DataSource,
    private readonly auditService: AuditService,
    private readonly notificationService: NotificationService,
  ) {}

  // ============================================================
  // API Product Management
  // ============================================================

  async createApiProduct(
    dto: CreateApiProductDto,
    actorId: string,
    organizationId: string,
  ): Promise<ApiProduct> {
    const slug = this.generateSlug(dto.name);
    const existing = await this.apiProductRepo.findOne({
      where: { slug, organization_id: organizationId },
    });
    if (existing) {
      throw new ConflictException('API product with this name already exists');
    }

    const apiProduct = Object.assign(new ApiProduct(), {
      ...dto,
      slug,
      organization_id: organizationId,
      owner_id: actorId,
      status: ApiProductStatus.DRAFT,
      visibility: dto.visibility || ApiProductVisibility.PRIVATE,
      rate_limits: dto.rate_limits || this.getDefaultRateLimits(),
      quotas: dto.quotas || this.getDefaultQuotas(),
      pricing: dto.pricing || this.getDefaultPricing(),
      sla: dto.sla || this.getDefaultSla(),
      auth_config: dto.auth_config || this.getDefaultAuthConfig(),
    });

    const saved = await this.apiProductRepo.save(apiProduct);

    // Create initial version
    await this.createApiVersion(
      {
        version: dto.version || '1.0.0',
        status: 'beta',
        release_notes: 'Initial release',
        openapi_spec: dto.openapi_spec,
      },
      actorId,
      organizationId,
      saved.id,
    );

    await this.auditService.log({
      organization_id: organizationId,
      actor_id: actorId,
      action: 'api_product.create',
      resource_type: 'api_product',
      resource_id: saved.id,
      metadata: { name: saved.name, slug: saved.slug },
    });

    return saved;
  }

  async getApiProduct(
    organizationId: string,
    id: string,
    includeRelations = false,
  ): Promise<ApiProduct> {
    const where: any = { id, organization_id: organizationId };
    const relations = includeRelations
      ? ['versions', 'subscriptions', 'apiKeys', 'documentation', 'reviews', 'changelog']
      : [];

    const apiProduct = await this.apiProductRepo.findOne({ where, relations });
    if (!apiProduct) throw new NotFoundException('API product not found');
    return apiProduct;
  }

  async getApiProductBySlug(
    organizationId: string,
    slug: string,
  ): Promise<ApiProduct> {
    const apiProduct = await this.apiProductRepo.findOne({
      where: { slug, organization_id: organizationId },
      relations: ['versions', 'documentation'],
    });
    if (!apiProduct) throw new NotFoundException('API product not found');
    return apiProduct;
  }

  async listApiProducts(
    filters: ApiProductFilters,
  ): Promise<{ items: ApiProduct[]; total: number }> {
    const {
      organizationId,
      status,
      visibility,
      category,
      search,
      page = 1,
      limit = 20,
      sortBy = 'created_at',
      sortOrder = 'DESC',
    } = filters;

    const qb = this.apiProductRepo.createQueryBuilder('ap')
      .where('ap.organization_id = :organizationId', { organizationId });

    if (status) qb.andWhere('ap.status = :status', { status });
    if (visibility) qb.andWhere('ap.visibility = :visibility', { visibility });
    if (category) qb.andWhere('ap.category = :category', { category });
    if (search) {
      qb.andWhere(
        '(ap.name ILIKE :search OR ap.description ILIKE :search OR ap.slug ILIKE :search)',
        { search: `%${search}%` },
      );
    }

    const allowedSortFields = ['name', 'created_at', 'updated_at', 'total_requests', 'active_subscriptions'];
    const sortField = allowedSortFields.includes(sortBy) ? sortBy : 'created_at';
    qb.orderBy(`ap.${sortField}`, sortOrder);

    qb.skip((page - 1) * limit).take(limit);

    const [items, total] = await qb.getManyAndCount();
    return { items, total };
  }

  async updateApiProduct(
    organizationId: string,
    id: string,
    dto: UpdateApiProductDto,
    actorId: string,
  ): Promise<ApiProduct> {
    const apiProduct = await this.getApiProduct(organizationId, id);

    const allowedFields: Array<keyof ApiProduct> = [
      'name',
      'description',
      'long_description',
      'protocol',
      'base_url',
      'status',
      'visibility',
      'version',
      'category',
      'tags',
      'documentation_url',
      'terms_of_service_url',
      'privacy_policy_url',
      'openapi_spec',
      'asyncapi_spec',
      'graphql_schema',
      'grpc_proto',
      'auth_config',
      'rate_limits',
      'quotas',
      'pricing',
      'sla',
      'deprecation_notice',
      'migration_guide_url',
      'metadata',
    ];

    for (const key of allowedFields) {
      if (dto[key] !== undefined) (apiProduct as any)[key] = dto[key];
    }

    apiProduct.updated_at = new Date();
    const saved = await this.apiProductRepo.save(apiProduct);

    await this.auditService.log({
      organization_id: organizationId,
      actor_id: actorId,
      action: 'api_product.update',
      resource_type: 'api_product',
      resource_id: id,
      metadata: { ...dto },
    });

    // If status changed to published, notify subscribers
    if (dto.status === ApiProductStatus.PUBLISHED && apiProduct.status !== ApiProductStatus.PUBLISHED) {
      await this.notifySubscribers(saved.id, 'api_product.published', {
        api_product_name: saved.name,
        version: saved.version,
      });
    }

    return saved;
  }

  async deleteApiProduct(
    organizationId: string,
    id: string,
    actorId: string,
  ): Promise<void> {
    const apiProduct = await this.getApiProduct(organizationId, id);

    if (apiProduct.active_subscriptions > 0) {
      throw new BadRequestException('Cannot delete API product with active subscriptions');
    }

    await this.apiProductRepo.remove(apiProduct);

    await this.auditService.log({
      organization_id: organizationId,
      actor_id: actorId,
      action: 'api_product.delete',
      resource_type: 'api_product',
      resource_id: id,
      metadata: { name: apiProduct.name },
    });
  }

  async publishApiProduct(
    organizationId: string,
    id: string,
    actorId: string,
  ): Promise<ApiProduct> {
    return this.updateApiProduct(organizationId, id, { status: ApiProductStatus.PUBLISHED }, actorId);
  }

  async deprecateApiProduct(
    organizationId: string,
    id: string,
    dto: { deprecation_notice: string; migration_guide_url?: string },
    actorId: string,
  ): Promise<ApiProduct> {
    const apiProduct = await this.getApiProduct(organizationId, id);
    apiProduct.status = ApiProductStatus.DEPRECATED;
    apiProduct.deprecated_at = new Date();
    apiProduct.deprecation_notice = dto.deprecation_notice;
    apiProduct.migration_guide_url = dto.migration_guide_url;

    const saved = await this.apiProductRepo.save(apiProduct);

    await this.auditService.log({
      organization_id: organizationId,
      actor_id: actorId,
      action: 'api_product.deprecate',
      resource_type: 'api_product',
      resource_id: id,
      metadata: { deprecation_notice: dto.deprecation_notice },
    });

    // Notify subscribers
    await this.notifySubscribers(id, 'api_product.deprecated', {
      api_product_name: apiProduct.name,
      deprecation_notice: dto.deprecation_notice,
      migration_guide_url: dto.migration_guide_url,
    });

    return saved;
  }

  // ============================================================
  // API Version Management
  // ============================================================

  async createApiVersion(
    dto: CreateApiVersionDto,
    actorId: string,
    organizationId: string,
    apiProductId: string,
  ): Promise<ApiVersion> {
    const apiProduct = await this.getApiProduct(organizationId, apiProductId);

    const existing = await this.apiVersionRepo.findOne({
      where: { api_product_id: apiProductId, version: dto.version },
    });
    if (existing) {
      throw new ConflictException('Version already exists');
    }

    const version = this.apiVersionRepo.create({
      ...dto,
      api_product_id: apiProductId,
      organization_id: organizationId,
      released_at: dto.status === 'stable' ? new Date() : null,
    });

    const saved = await this.apiVersionRepo.save(version);

    // Update API product version if this is the latest stable
    if (dto.status === 'stable') {
      apiProduct.version = dto.version;
      if (dto.openapi_spec) {
        apiProduct.openapi_spec = dto.openapi_spec;
      }
      await this.apiProductRepo.save(apiProduct);
    }

    // Create changelog entry
    await this.createChangelog(
      {
        api_product_id: apiProductId,
        version: dto.version,
        type: 'added',
        description: `Released version ${dto.version}`,
        details: { release_notes: dto.release_notes },
        is_breaking: dto.breaking_changes && dto.breaking_changes.length > 0,
      },
      actorId,
      organizationId,
    );

    await this.auditService.log({
      organization_id: organizationId,
      actor_id: actorId,
      action: 'api_version.create',
      resource_type: 'api_version',
      resource_id: saved.id,
      metadata: { api_product_id: apiProductId, version: dto.version },
    });

    return saved;
  }

  async listApiVersions(
    organizationId: string,
    apiProductId: string,
  ): Promise<ApiVersion[]> {
    return this.apiVersionRepo.find({
      where: { api_product_id: apiProductId, organization_id: organizationId },
      order: { created_at: 'DESC' },
    });
  }

  async getApiVersion(
    organizationId: string,
    apiProductId: string,
    versionId: string,
  ): Promise<ApiVersion> {
    const version = await this.apiVersionRepo.findOne({
      where: { id: versionId, api_product_id: apiProductId, organization_id: organizationId },
    });
    if (!version) throw new NotFoundException('API version not found');
    return version;
  }

  // ============================================================
  // Subscription Management
  // ============================================================

  async createSubscription(
    dto: CreateSubscriptionDto,
    actorId: string,
    organizationId: string,
  ): Promise<ApiSubscription> {
    const apiProduct = await this.getApiProduct(organizationId, dto.api_product_id);

    if (apiProduct.status !== ApiProductStatus.PUBLISHED) {
      throw new BadRequestException('Can only subscribe to published API products');
    }

    // Check if already subscribed
    const existing = await this.subscriptionRepo.findOne({
      where: {
        api_product_id: dto.api_product_id,
        subscriber_id: organizationId,
        status: In(['pending', 'active']),
      },
    });
    if (existing) {
      throw new ConflictException('Already subscribed to this API product');
    }

    // Generate API key
    const apiKey = await this.generateApiKey({
      name: `${apiProduct.name} - ${organizationId}`,
      api_product_id: dto.api_product_id,
      scopes: apiProduct.auth_config?.config?.scopes || ['read'],
      allowed_ips: [],
      allowed_referrers: [],
    }, actorId, organizationId);

    const subscription = this.subscriptionRepo.create({
      api_product_id: dto.api_product_id,
      subscriber_id: organizationId,
      api_key_id: apiKey.id,
      status: apiProduct.pricing?.model === 'free' ? 'active' : 'pending',
      tier_name: dto.tier_name || apiProduct.pricing?.tiers[0]?.name || 'default',
      tier_config: dto.tier_config || {},
      price: apiProduct.pricing?.tiers.find(t => t.name === dto.tier_name)?.price || 0,
      currency: apiProduct.pricing?.currency || 'USD',
      billing_interval: apiProduct.pricing?.model === 'subscription' ? 'monthly' : 'usage_based',
      custom_limits: dto.custom_limits || {},
      organization_id: organizationId,
    });

    const saved = await this.subscriptionRepo.save(subscription);

    // Update API key with subscription reference
    apiKey.subscription_id = saved.id;
    await this.apiKeyRepo.save(apiKey);

    // Update API product stats
    await this.apiProductRepo.increment({ id: dto.api_product_id }, 'total_subscriptions', 1);
    if (saved.status === 'active') {
      await this.apiProductRepo.increment({ id: dto.api_product_id }, 'active_subscriptions', 1);
    }

    await this.auditService.log({
      organization_id: organizationId,
      actor_id: actorId,
      action: 'api_subscription.create',
      resource_type: 'api_subscription',
      resource_id: saved.id,
      metadata: { api_product_id: dto.api_product_id, tier: saved.tier_name },
    });

    return saved;
  }

  async getSubscription(
    organizationId: string,
    id: string,
  ): Promise<ApiSubscription> {
    const subscription = await this.subscriptionRepo.findOne({
      where: { id, organization_id: organizationId },
      relations: ['apiProduct', 'apiKey'],
    });
    if (!subscription) throw new NotFoundException('Subscription not found');
    return subscription;
  }

  async listSubscriptions(
    organizationId: string,
    status?: string,
    page = 1,
    limit = 20,
  ): Promise<{ items: ApiSubscription[]; total: number }> {
    const where: any = { organization_id: organizationId };
    if (status) where.status = status;

    const [items, total] = await this.subscriptionRepo.findAndCount({
      where,
      order: { created_at: 'DESC' },
      skip: (page - 1) * limit,
      take: limit,
      relations: ['apiProduct'],
    });

    return { items, total };
  }

  async updateSubscriptionStatus(
    organizationId: string,
    id: string,
    status: string,
    actorId: string,
  ): Promise<ApiSubscription> {
    const subscription = await this.getSubscription(organizationId, id);
    const oldStatus = subscription.status;

    subscription.status = status as any;
    if (status === 'cancelled') {
      subscription.cancelled_at = new Date();
    }
    const saved = await this.subscriptionRepo.save(subscription);

    // Update API product stats
    if (oldStatus === 'active' && status !== 'active') {
      await this.apiProductRepo.decrement({ id: subscription.api_product_id }, 'active_subscriptions', 1);
    } else if (oldStatus !== 'active' && status === 'active') {
      await this.apiProductRepo.increment({ id: subscription.api_product_id }, 'active_subscriptions', 1);
    }

    await this.auditService.log({
      organization_id: organizationId,
      actor_id: actorId,
      action: 'api_subscription.status_update',
      resource_type: 'api_subscription',
      resource_id: id,
      metadata: { old_status: oldStatus, new_status: status },
    });

    return saved;
  }

  // ============================================================
  // API Key Management
  // ============================================================

  async generateApiKey(
    dto: CreateApiKeyDto,
    actorId: string,
    organizationId: string,
  ): Promise<ApiKey & { full_key: string }> {
    const apiProduct = await this.getApiProduct(organizationId, dto.api_product_id);

    const keyPrefix = `${this.KEY_PREFIX}_${apiProduct.slug.substring(0, 8)}`;
    const keyBody = crypto.randomBytes(this.KEY_LENGTH).toString('hex');
    const fullKey = `${keyPrefix}_${keyBody}`;
    const keyHash = crypto.createHash('sha256').update(fullKey).digest('hex');
    const keySuffix = keyBody.slice(-8);

    const apiKey = this.apiKeyRepo.create({
      name: dto.name,
      key_prefix: keyPrefix,
      key_hash: keyHash,
      key_suffix: keySuffix,
      api_product_id: dto.api_product_id,
      subscription_id: dto.subscription_id,
      scopes: dto.scopes || ['read'],
      allowed_ips: dto.allowed_ips || [],
      allowed_referrers: dto.allowed_referrers || [],
      expires_at: dto.expires_at ? new Date(dto.expires_at) : null,
      organization_id: organizationId,
      created_by_id: actorId,
    });

    const saved = await this.apiKeyRepo.save(apiKey);

    await this.auditService.log({
      organization_id: organizationId,
      actor_id: actorId,
      action: 'api_key.create',
      resource_type: 'api_key',
      resource_id: saved.id,
      metadata: { name: saved.name, api_product_id: dto.api_product_id },
    });

    // Return the full key only once
    return Object.assign(saved, { full_key: fullKey });
  }

  async validateApiKey(key: string): Promise<ApiKey | null> {
    const keyPrefix = key.split('_').slice(0, 2).join('_');
    const keyHash = crypto.createHash('sha256').update(key).digest('hex');

    const apiKey = await this.apiKeyRepo.findOne({
      where: { key_prefix: keyPrefix, key_hash: keyHash, status: 'active' },
      relations: ['apiProduct', 'subscription'],
    });

    if (!apiKey) return null;
    if (apiKey.expires_at && new Date() > apiKey.expires_at) return null;
    if (apiKey.apiProduct.status !== ApiProductStatus.PUBLISHED) return null;
    if (apiKey.subscription && apiKey.subscription.status !== 'active') return null;

    return apiKey;
  }

  async listApiKeys(
    organizationId: string,
    apiProductId?: string,
    status?: string,
  ): Promise<ApiKey[]> {
    const where: any = { organization_id: organizationId };
    if (apiProductId) where.api_product_id = apiProductId;
    if (status) where.status = status;

    return this.apiKeyRepo.find({
      where,
      order: { created_at: 'DESC' },
      relations: ['subscription'],
    });
  }

  async revokeApiKey(
    organizationId: string,
    id: string,
    actorId: string,
    reason?: string,
  ): Promise<ApiKey> {
    const apiKey = await this.apiKeyRepo.findOne({
      where: { id, organization_id: organizationId },
    });
    if (!apiKey) throw new NotFoundException('API key not found');

    apiKey.status = 'revoked';
    apiKey.metadata = { ...apiKey.metadata, revocation_reason: reason, revoked_by: actorId, revoked_at: new Date() };
    const saved = await this.apiKeyRepo.save(apiKey);

    await this.auditService.log({
      organization_id: organizationId,
      actor_id: actorId,
      action: 'api_key.revoke',
      resource_type: 'api_key',
      resource_id: id,
      metadata: { reason },
    });

    return saved;
  }

  async rotateApiKey(
    organizationId: string,
    id: string,
    actorId: string,
  ): Promise<{ oldKey: ApiKey; newKey: ApiKey & { full_key: string } }> {
    const oldKey = await this.apiKeyRepo.findOne({
      where: { id, organization_id: organizationId },
    });
    if (!oldKey) throw new NotFoundException('API key not found');

    // Revoke old key
    oldKey.status = 'revoked';
    oldKey.metadata = { ...oldKey.metadata, rotated_at: new Date(), rotated_by: actorId };
    await this.apiKeyRepo.save(oldKey);

    // Create new key
    const newKey = await this.generateApiKey(
      {
        name: oldKey.name,
        api_product_id: oldKey.api_product_id,
        subscription_id: oldKey.subscription_id,
        scopes: oldKey.scopes,
        allowed_ips: oldKey.allowed_ips,
        allowed_referrers: oldKey.allowed_referrers,
        expires_at: oldKey.expires_at?.toISOString(),
      },
      actorId,
      organizationId,
    );

    await this.auditService.log({
      organization_id: organizationId,
      actor_id: actorId,
      action: 'api_key.rotate',
      resource_type: 'api_key',
      resource_id: id,
      metadata: { new_key_id: newKey.id },
    });

    return { oldKey, newKey };
  }

  // ============================================================
  // Documentation Management
  // ============================================================

  async createDocumentation(
    dto: CreateDocumentationDto,
    actorId: string,
    organizationId: string,
  ): Promise<ApiDocumentation> {
    const apiProduct = await this.getApiProduct(organizationId, dto.api_product_id);

    const existing = await this.documentationRepo.findOne({
      where: { api_product_id: dto.api_product_id, slug: dto.slug },
    });
    if (existing) {
      throw new ConflictException('Documentation with this slug already exists');
    }

    const maxOrder = await this.documentationRepo
      .createQueryBuilder('doc')
      .select('MAX(doc.order_index)', 'max')
      .where('doc.api_product_id = :apiProductId', { apiProductId: dto.api_product_id })
      .getRawOne();

    const documentation = this.documentationRepo.create({
      ...dto,
      order_index: dto.order_index ?? (maxOrder?.max || 0) + 1,
      author_id: actorId,
      organization_id: organizationId,
    });

    const saved = await this.documentationRepo.save(documentation);

    await this.auditService.log({
      organization_id: organizationId,
      actor_id: actorId,
      action: 'api_documentation.create',
      resource_type: 'api_documentation',
      resource_id: saved.id,
      metadata: { api_product_id: dto.api_product_id, type: dto.type, title: dto.title },
    });

    return saved;
  }

  async listDocumentation(
    organizationId: string,
    apiProductId: string,
    type?: string,
  ): Promise<ApiDocumentation[]> {
    const where: any = { api_product_id: apiProductId, organization_id: organizationId };
    if (type) where.type = type;

    return this.documentationRepo.find({
      where,
      order: { order_index: 'ASC', created_at: 'ASC' },
    });
  }

  async updateDocumentation(
    organizationId: string,
    id: string,
    dto: Partial<CreateDocumentationDto>,
    actorId: string,
  ): Promise<ApiDocumentation> {
    const documentation = await this.documentationRepo.findOne({
      where: { id, organization_id: organizationId },
    });
    if (!documentation) throw new NotFoundException('Documentation not found');

    const allowedFields: Array<keyof ApiDocumentation> = [
      'type', 'title', 'slug', 'description', 'content', 'order_index', 'is_published', 'metadata',
    ];
    for (const key of allowedFields) {
      if (dto[key] !== undefined) (documentation as any)[key] = dto[key];
    }
    documentation.updated_at = new Date();

    const saved = await this.documentationRepo.save(documentation);

    await this.auditService.log({
      organization_id: organizationId,
      actor_id: actorId,
      action: 'api_documentation.update',
      resource_type: 'api_documentation',
      resource_id: id,
      metadata: dto,
    });

    return saved;
  }

  async deleteDocumentation(
    organizationId: string,
    id: string,
    actorId: string,
  ): Promise<void> {
    const documentation = await this.documentationRepo.findOne({
      where: { id, organization_id: organizationId },
    });
    if (!documentation) throw new NotFoundException('Documentation not found');

    await this.documentationRepo.remove(documentation);

    await this.auditService.log({
      organization_id: organizationId,
      actor_id: actorId,
      action: 'api_documentation.delete',
      resource_type: 'api_documentation',
      resource_id: id,
    });
  }

  // ============================================================
  // Reviews & Ratings
  // ============================================================

  async createReview(
    dto: CreateReviewDto,
    actorId: string,
    organizationId: string,
  ): Promise<ApiReview> {
    const apiProduct = await this.getApiProduct(organizationId, dto.api_product_id);

    // Check if user already reviewed
    const existing = await this.reviewRepo.findOne({
      where: { api_product_id: dto.api_product_id, reviewer_id: actorId },
    });
    if (existing) {
      throw new ConflictException('You have already reviewed this API product');
    }

    const review = this.reviewRepo.create({
      ...dto,
      reviewer_id: actorId,
      organization_id: organizationId,
      status: 'pending', // Requires moderation
    });

    const saved = await this.reviewRepo.save(review);

    await this.auditService.log({
      organization_id: organizationId,
      actor_id: actorId,
      action: 'api_review.create',
      resource_type: 'api_review',
      resource_id: saved.id,
      metadata: { api_product_id: dto.api_product_id, rating: dto.rating },
    });

    return saved;
  }

  async moderateReview(
    organizationId: string,
    reviewId: string,
    status: 'approved' | 'rejected' | 'flagged',
    actorId: string,
    notes?: string,
  ): Promise<ApiReview> {
    const review = await this.reviewRepo.findOne({
      where: { id: reviewId, organization_id: organizationId },
    });
    if (!review) throw new NotFoundException('Review not found');

    review.status = status;
    review.moderated_by_id = actorId;
    review.moderated_at = new Date();
    review.moderation_notes = notes;

    const saved = await this.reviewRepo.save(review);

    // Update API product rating if approved
    if (status === 'approved') {
      await this.updateApiProductRating(organizationId, review.api_product_id);
    }

    await this.auditService.log({
      organization_id: organizationId,
      actor_id: actorId,
      action: 'api_review.moderate',
      resource_type: 'api_review',
      resource_id: reviewId,
      metadata: { status, notes },
    });

    return saved;
  }

  async listReviews(
    organizationId: string,
    apiProductId: string,
    status?: string,
  ): Promise<ApiReview[]> {
    const where: any = { api_product_id: apiProductId, organization_id: organizationId };
    if (status) where.status = status;

    return this.reviewRepo.find({
      where,
      order: { created_at: 'DESC' },
      relations: ['reviewer'],
    });
  }

  private async updateApiProductRating(
    organizationId: string,
    apiProductId: string,
  ): Promise<void> {
    const reviews = await this.reviewRepo.find({
      where: { api_product_id: apiProductId, organization_id: organizationId, status: 'approved' },
    });

    if (reviews.length === 0) return;

    const avgRating = reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length;
    // Could store this on the API product entity
  }

  // ============================================================
  // Changelog
  // ============================================================

  async createChangelog(
    dto: CreateChangelogDto,
    actorId: string,
    organizationId: string,
  ): Promise<ApiChangelog> {
    const changelog = this.changelogRepo.create({
      ...dto,
      organization_id: organizationId,
      published_at: new Date(),
    });

    const saved = await this.changelogRepo.save(changelog);

    await this.auditService.log({
      organization_id: organizationId,
      actor_id: actorId,
      action: 'api_changelog.create',
      resource_type: 'api_changelog',
      resource_id: saved.id,
      metadata: { api_product_id: dto.api_product_id, version: dto.version, type: dto.type },
    });

    return saved;
  }

  async listChangelog(
    organizationId: string,
    apiProductId: string,
    limit = 50,
  ): Promise<ApiChangelog[]> {
    return this.changelogRepo.find({
      where: { api_product_id: apiProductId, organization_id: organizationId },
      order: { published_at: 'DESC' },
      take: limit,
    });
  }

  // ============================================================
  // Analytics & Metrics
  // ============================================================

  async getApiProductAnalytics(
    organizationId: string,
    apiProductId: string,
    days = 30,
  ): Promise<{
    requests_over_time: { date: string; count: number }[];
    response_times: { date: string; avg_ms: number; p95_ms: number; p99_ms: number }[];
    error_rates: { date: string; rate: number }[];
    top_endpoints: { endpoint: string; count: number; avg_ms: number }[];
    top_consumers: { organization_id: string; organization_name: string; requests: number }[];
    geographic_distribution: { country: string; requests: number }[];
    status_codes: { code: number; count: number }[];
  }> {
    // This would query from an analytics/events table
    // For now, return mock structure
    return {
      requests_over_time: [],
      response_times: [],
      error_rates: [],
      top_endpoints: [],
      top_consumers: [],
      geographic_distribution: [],
      status_codes: [],
    };
  }

  async getSubscriptionUsage(
    organizationId: string,
    subscriptionId: string,
    days = 30,
  ): Promise<{
    requests_over_time: { date: string; count: number }[];
    endpoint_breakdown: { endpoint: string; method: string; count: number; avg_ms: number }[];
    error_breakdown: { code: number; count: number; endpoint: string }[];
    quota_usage: { used: number; limit: number; percentage: number };
  }> {
    // This would query from analytics/events
    return {
      requests_over_time: [],
      endpoint_breakdown: [],
      error_breakdown: [],
      quota_usage: { used: 0, limit: 0, percentage: 0 },
    };
  }

  // ============================================================
  // SDK Generation
  // ============================================================

  async generateSdk(
    organizationId: string,
    apiProductId: string,
    language: 'typescript' | 'python' | 'go' | 'java' | 'csharp' | 'ruby' | 'php',
    actorId: string,
  ): Promise<{ download_url: string; expires_at: Date }> {
    const apiProduct = await this.getApiProduct(organizationId, apiProductId, true);

    if (!apiProduct.openapi_spec) {
      throw new BadRequestException('OpenAPI specification not available for SDK generation');
    }

    // In production, this would use a code generation library like openapi-generator
    // For now, return a placeholder
    const downloadUrl = `/api/v1/developer-platform/api-products/${apiProductId}/sdks/${language}`;

    await this.auditService.log({
      organization_id: organizationId,
      actor_id: actorId,
      action: 'api_sdk.generate',
      resource_type: 'api_product',
      resource_id: apiProductId,
      metadata: { language },
    });

    return {
      download_url: downloadUrl,
      expires_at: new Date(Date.now() + 24 * 60 * 60 * 1000), // 24 hours
    };
  }

  // ============================================================
  // Helper Methods
  // ============================================================

  private generateSlug(name: string): string {
    return name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '')
      .substring(0, 100);
  }

  private getDefaultRateLimits() {
    return {
      requests_per_minute: 60,
      requests_per_hour: 1000,
      requests_per_day: 10000,
      burst_allowance: 10,
      custom_rules: [],
    };
  }

  private getDefaultQuotas() {
    return {
      monthly_requests: 100000,
      daily_requests: 10000,
      concurrent_connections: 100,
      bandwidth_mbps: 100,
    };
  }

  private getDefaultPricing() {
    return {
      model: 'free',
      currency: 'USD',
      tiers: [
        {
          name: 'Free',
          price: 0,
          interval: 'monthly',
          included_requests: 10000,
          overage_price: 0,
          features: ['Basic access', 'Community support'],
          limits: {},
        },
      ],
      free_tier: {
        requests_per_month: 10000,
        features: ['Basic access', 'Community support'],
      },
    };
  }

  private getDefaultSla() {
    return {
      uptime_percentage: 99.9,
      response_time_ms: 500,
      support_level: 'community',
      penalty_clauses: [],
    };
  }

  private getDefaultAuthConfig() {
    return {
      type: 'api_key',
      config: {
        header_name: 'X-API-Key',
        scopes: ['read', 'write'],
      },
    };
  }

  private async notifySubscribers(
    apiProductId: string,
    eventType: string,
    data: Record<string, any>,
  ): Promise<void> {
    const subscriptions = await this.subscriptionRepo.find({
      where: { api_product_id: apiProductId, status: 'active' },
      relations: ['subscriber'],
    });

    for (const sub of subscriptions) {
      await this.notificationService.sendNotification({
        organization_id: sub.subscriber_id,
        type: 'api_product_update',
        title: `API Product Update: ${data.api_product_name}`,
        message: `${eventType.replace('api_product.', '')} - ${data.deprecation_notice || data.version || ''}`,
        priority: eventType === 'api_product.deprecated' ? 'high' : 'normal',
        channels: ['in_app', 'email'],
        metadata: { api_product_id: apiProductId, event_type: eventType, ...data },
      });
    }
  }
}
