import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
  ConflictException,
  Inject,
  forwardRef,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In, Between, MoreThanOrEqual, LessThanOrEqual, Not, ILike, Brackets } from 'typeorm';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Cron, CronExpression } from '@nestjs/schedule';
import { ConfigService } from '@nestjs/config';
import * as crypto from 'crypto';

import {
  AiAgentMarketplaceItem,
  AiAgentMarketplaceVersion,
  AiAgentMarketplaceReview,
  AiAgentMarketplaceInstallation,
  AiAgentMarketplaceFavorite,
  AiAgentMarketplaceCollection,
  AiAgentMarketplaceCollectionItem,
  AiAgentMarketplacePurchase,
  AiAgentMarketplaceAnalyticsEvent,
  MarketplaceItemType,
  MarketplaceItemStatus,
  LicenseType,
  ReviewStatus,
} from '../entities/ai-agent-marketplace.entity';

import {
  CreateMarketplaceItemDto,
  UpdateMarketplaceItemDto,
  MarketplaceItemQueryDto,
  CreateReviewDto,
  UpdateReviewDto,
  InstallItemDto,
  CreateCollectionDto,
  UpdateCollectionDto,
  AddToCollectionDto,
  PurchaseItemDto,
  MarketplaceAnalyticsEventDto,
  ModerationActionDto,
  BulkModerationDto,
  FeatureItemDto,
  VerifyItemDto,
} from '../dto/ai-agent-marketplace.dto';

import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { NotificationsService } from '../../notifications/notifications.service';
import { AiAgentOrchestrationService } from '../../ai-agent-orchestration/services/ai-agent-orchestration.service';

@Injectable()
export class AiAgentMarketplaceService {
  private readonly logger = new Logger(AiAgentMarketplaceService.name);

  constructor(
    @InjectRepository(AiAgentMarketplaceItem)
    private readonly itemRepository: Repository<AiAgentMarketplaceItem>,

    @InjectRepository(AiAgentMarketplaceVersion)
    private readonly versionRepository: Repository<AiAgentMarketplaceVersion>,

    @InjectRepository(AiAgentMarketplaceReview)
    private readonly reviewRepository: Repository<AiAgentMarketplaceReview>,

    @InjectRepository(AiAgentMarketplaceInstallation)
    private readonly installationRepository: Repository<AiAgentMarketplaceInstallation>,

    @InjectRepository(AiAgentMarketplaceFavorite)
    private readonly favoriteRepository: Repository<AiAgentMarketplaceFavorite>,

    @InjectRepository(AiAgentMarketplaceCollection)
    private readonly collectionRepository: Repository<AiAgentMarketplaceCollection>,

    @InjectRepository(AiAgentMarketplaceCollectionItem)
    private readonly collectionItemRepository: Repository<AiAgentMarketplaceCollectionItem>,

    @InjectRepository(AiAgentMarketplacePurchase)
    private readonly purchaseRepository: Repository<AiAgentMarketplacePurchase>,

    @InjectRepository(AiAgentMarketplaceAnalyticsEvent)
    private readonly analyticsRepository: Repository<AiAgentMarketplaceAnalyticsEvent>,

    private readonly configService: ConfigService,
    private readonly eventEmitter: EventEmitter2,
    private readonly notificationsService: NotificationsService,
    @Inject(forwardRef(() => AiAgentOrchestrationService))
    private readonly orchestrationService: AiAgentOrchestrationService,
  ) {}

  // ==================== ITEM MANAGEMENT ====================

  async createItem(
    createItemDto: CreateMarketplaceItemDto,
    organizationId: string,
    userId: string,
  ): Promise<AiAgentMarketplaceItem> {
    const item = this.itemRepository.create({
      ...createItemDto,
      organizationId,
      authorId: userId,
      status: MarketplaceItemStatus.DRAFT,
      version: createItemDto.version || '1.0.0',
      configuration: createItemDto.configuration || {},
      schema: createItemDto.schema || {},
      requirements: createItemDto.requirements || {},
      compatibility: createItemDto.compatibility || {},
      metadata: createItemDto.metadata || {},
      pricingTiers: createItemDto.pricingTiers || [],
      tags: createItemDto.tags || [],
      licenseType: createItemDto.licenseType || LicenseType.FREE,
      price: createItemDto.price || 0,
      currency: createItemDto.currency || 'USD',
      isPublic: createItemDto.isPublic || false,
      allowReviews: createItemDto.allowReviews !== false,
      allowForking: createItemDto.allowForking !== false,
    });

    const savedItem = await this.itemRepository.save(item);

    // Create initial version
    await this.createVersion(savedItem.id, {
      version: savedItem.version,
      changelog: 'Initial version',
      configuration: savedItem.configuration,
      schema: savedItem.schema,
      compatibility: savedItem.compatibility,
      isLatest: true,
      isStable: true,
    });

    this.eventEmitter.emit('marketplace.item.created', {
      itemId: savedItem.id,
      organizationId,
      userId,
      type: savedItem.type,
    });

    this.logger.log(`Created marketplace item ${savedItem.id} for organization ${organizationId}`);
    return savedItem;
  }

  async getItem(id: string, organizationId?: string): Promise<AiAgentMarketplaceItem> {
    const query = this.itemRepository.createQueryBuilder('item')
      .leftJoinAndSelect('item.organization', 'organization')
      .where('item.id = :id', { id });

    if (organizationId) {
      query.andWhere('(item.organizationId = :organizationId OR item.isPublic = true)', { organizationId });
    }

    const item = await query.getOne();

    if (!item) {
      throw new NotFoundException(`Marketplace item ${id} not found`);
    }

    return item;
  }

  async getItemWithRelations(id: string, organizationId?: string): Promise<AiAgentMarketplaceItem> {
    const query = this.itemRepository.createQueryBuilder('item')
      .leftJoinAndSelect('item.organization', 'organization')
      .leftJoinAndSelect('item.versions', 'versions')
      .leftJoinAndSelect('item.reviews', 'reviews')
      .leftJoinAndSelect('reviews.user', 'reviewUser')
      .leftJoinAndSelect('item.installations', 'installations')
      .where('item.id = :id', { id });

    if (organizationId) {
      query.andWhere('(item.organizationId = :organizationId OR item.isPublic = true)', { organizationId });
    }

    const item = await query.getOne();

    if (!item) {
      throw new NotFoundException(`Marketplace item ${id} not found`);
    }

    return item;
  }

  async getItems(query: MarketplaceItemQueryDto, organizationId?: string): Promise<{ data: AiAgentMarketplaceItem[]; total: number }> {
    const qb = this.itemRepository.createQueryBuilder('item')
      .leftJoinAndSelect('item.organization', 'organization')
      .where('item.deletedAt IS NULL');

    if (organizationId) {
      qb.andWhere('(item.organizationId = :organizationId OR item.isPublic = true)', { organizationId });
    }

    if (query.search) {
      qb.andWhere('(item.name ILIKE :search OR item.description ILIKE :search)', { search: `%${query.search}%` });
    }

    if (query.type) {
      qb.andWhere('item.type = :type', { type: query.type });
    }

    if (query.status) {
      qb.andWhere('item.status = :status', { status: query.status });
    } else if (!organizationId) {
      // Public queries only see published items
      qb.andWhere('item.status = :publishedStatus', { publishedStatus: MarketplaceItemStatus.PUBLISHED });
    }

    if (query.category) {
      qb.andWhere('item.category = :category', { category: query.category });
    }

    if (query.tags && query.tags.length > 0) {
      qb.andWhere('item.tags && :tags', { tags: query.tags });
    }

    if (query.licenseType) {
      qb.andWhere('item.licenseType = :licenseType', { licenseType: query.licenseType });
    }

    if (query.isPublic !== undefined) {
      qb.andWhere('item.isPublic = :isPublic', { isPublic: query.isPublic });
    }

    if (query.isFeatured !== undefined) {
      qb.andWhere('item.isFeatured = :isFeatured', { isFeatured: query.isFeatured });
    }

    if (query.isVerified !== undefined) {
      qb.andWhere('item.isVerified = :isVerified', { isVerified: query.isVerified });
    }

    if (query.minPrice !== undefined) {
      qb.andWhere('item.price >= :minPrice', { minPrice: query.minPrice });
    }

    if (query.maxPrice !== undefined) {
      qb.andWhere('item.price <= :maxPrice', { maxPrice: query.maxPrice });
    }

    if (query.minRating !== undefined) {
      qb.andWhere('item.averageRating >= :minRating', { minRating: query.minRating });
    }

    if (query.authorId) {
      qb.andWhere('item.authorId = :authorId', { authorId: query.authorId });
    }

    if (query.organizationId) {
      qb.andWhere('item.organizationId = :organizationId', { organizationId: query.organizationId });
    }

    const sortBy = query.sortBy || 'createdAt';
    const sortOrder = query.sortOrder || 'DESC';
    qb.orderBy(`item.${sortBy}`, sortOrder);

    const page = query.page || 1;
    const limit = query.limit || 20;
    qb.skip((page - 1) * limit).take(limit);

    const [items, total] = await qb.getManyAndCount();

    return { data: items, total };
  }

  async updateItem(
    id: string,
    updateItemDto: UpdateMarketplaceItemDto,
    organizationId: string,
    userId: string,
  ): Promise<AiAgentMarketplaceItem> {
    const item = await this.getItem(id, organizationId);

    if (item.organizationId !== organizationId) {
      throw new ForbiddenException('Not authorized to update this item');
    }

    // If item is published, create a new version
    const wasPublished = item.status === MarketplaceItemStatus.PUBLISHED;
    const versionChanged = updateItemDto.version && updateItemDto.version !== item.version;

    Object.assign(item, updateItemDto);
    item.lastUpdatedAt = new Date();

    const savedItem = await this.itemRepository.save(item);

    if (wasPublished && versionChanged) {
      await this.createVersion(savedItem.id, {
        version: savedItem.version,
        changelog: 'Updated version',
        configuration: savedItem.configuration,
        schema: savedItem.schema,
        compatibility: savedItem.compatibility,
        isLatest: true,
        isStable: true,
      });
    }

    this.eventEmitter.emit('marketplace.item.updated', {
      itemId: savedItem.id,
      organizationId,
      userId,
      changes: updateItemDto,
    });

    return savedItem;
  }

  async deleteItem(id: string, organizationId: string, userId: string): Promise<void> {
    const item = await this.getItem(id, organizationId);

    if (item.organizationId !== organizationId) {
      throw new ForbiddenException('Not authorized to delete this item');
    }

    await this.itemRepository.remove(item);

    this.eventEmitter.emit('marketplace.item.deleted', {
      itemId: id,
      organizationId,
      userId,
    });
  }

  async submitForReview(id: string, organizationId: string, userId: string): Promise<AiAgentMarketplaceItem> {
    const item = await this.getItem(id, organizationId);

    if (item.organizationId !== organizationId) {
      throw new ForbiddenException('Not authorized to submit this item for review');
    }

    if (item.status !== MarketplaceItemStatus.DRAFT && item.status !== MarketplaceItemStatus.REJECTED) {
      throw new BadRequestException('Only draft or rejected items can be submitted for review');
    }

    item.status = MarketplaceItemStatus.PENDING_REVIEW;
    const savedItem = await this.itemRepository.save(item);

    this.eventEmitter.emit('marketplace.item.submitted_for_review', {
      itemId: savedItem.id,
      organizationId,
      userId,
    });

    // Notify moderators
    await this.notificationsService.create({
      type: 'marketplace_review_required',
      title: 'Marketplace Item Requires Review',
      message: `Item "${item.name}" has been submitted for review`,
      userId: 'moderators', // System-wide notification
      action_data: { organizationId, itemId: item.id },
    });

    return savedItem;
  }

  async moderateItem(
    id: string,
    moderationAction: ModerationActionDto,
    moderatorId: string,
  ): Promise<AiAgentMarketplaceItem> {
    const item = await this.itemRepository.findOne({ where: { id } });

    if (!item) {
      throw new NotFoundException(`Marketplace item ${id} not found`);
    }

    if (item.status !== MarketplaceItemStatus.PENDING_REVIEW) {
      throw new BadRequestException('Only items pending review can be moderated');
    }

    const previousStatus = item.status;
    item.status = moderationAction.status === ReviewStatus.APPROVED
      ? MarketplaceItemStatus.APPROVED
      : MarketplaceItemStatus.REJECTED;
    item.reviewerId = moderatorId;
    item.reviewNotes = moderationAction.notes;
    item.reviewedAt = new Date();

    if (item.status === MarketplaceItemStatus.APPROVED) {
      item.status = MarketplaceItemStatus.PUBLISHED;
      item.publishedAt = new Date();
      item.isPublic = true;
    }

    const savedItem = await this.itemRepository.save(item);

    this.eventEmitter.emit('marketplace.item.moderated', {
      itemId: savedItem.id,
      previousStatus,
      newStatus: savedItem.status,
      moderatorId,
      notes: moderationAction.notes,
    });

    // Notify author
    await this.notificationsService.create({
      type: 'marketplace_item_moderated',
      title: `Marketplace Item ${item.status === MarketplaceItemStatus.PUBLISHED ? 'Approved' : 'Rejected'}`,
      message: `Your item "${item.name}" has been ${item.status === MarketplaceItemStatus.PUBLISHED ? 'approved and published' : 'rejected'}`,
      userId: item.authorId,
      action_data: { organizationId: item.organizationId, itemId: item.id, status: item.status },
    });

    return savedItem;
  }

  async bulkModerate(
    bulkModeration: BulkModerationDto,
    moderatorId: string,
  ): Promise<{ updated: number; failed: number; errors: Array<{ itemId: string; error: string }> }> {
    let updated = 0;
    const errors: Array<{ itemId: string; error: string }> = [];

    for (const itemId of bulkModeration.itemIds) {
      try {
        const item = await this.itemRepository.findOne({ where: { id: itemId } });

        if (!item) {
          errors.push({ itemId, error: 'Item not found' });
          continue;
        }

        if (item.status !== MarketplaceItemStatus.PENDING_REVIEW) {
          errors.push({ itemId, error: 'Item is not pending review' });
          continue;
        }

        const previousStatus = item.status;
        item.status = bulkModeration.status;
        item.reviewerId = moderatorId;
        item.reviewNotes = bulkModeration.notes;
        item.reviewedAt = new Date();

        if (item.status === MarketplaceItemStatus.APPROVED) {
          item.status = MarketplaceItemStatus.PUBLISHED;
          item.publishedAt = new Date();
          item.isPublic = true;
        }

        await this.itemRepository.save(item);
        updated++;

        this.eventEmitter.emit('marketplace.item.moderated', {
          itemId: item.id,
          previousStatus,
          newStatus: item.status,
          moderatorId,
          notes: bulkModeration.notes,
        });
      } catch (error) {
        errors.push({ itemId, error: (error as Error).message });
      }
    }

    return { updated, failed: errors.length, errors };
  }

  async featureItem(id: string, featureDto: FeatureItemDto, moderatorId: string): Promise<AiAgentMarketplaceItem> {
    const item = await this.itemRepository.findOne({ where: { id } });

    if (!item) {
      throw new NotFoundException(`Marketplace item ${id} not found`);
    }

    if (item.status !== MarketplaceItemStatus.PUBLISHED) {
      throw new BadRequestException('Only published items can be featured');
    }

    item.isFeatured = featureDto.featured;
    const savedItem = await this.itemRepository.save(item);

    this.eventEmitter.emit('marketplace.item.featured', {
      itemId: savedItem.id,
      featured: featureDto.featured,
      moderatorId,
      reason: featureDto.reason,
    });

    return savedItem;
  }

  async verifyItem(id: string, verifyDto: VerifyItemDto, moderatorId: string): Promise<AiAgentMarketplaceItem> {
    const item = await this.itemRepository.findOne({ where: { id } });

    if (!item) {
      throw new NotFoundException(`Marketplace item ${id} not found`);
    }

    item.isVerified = verifyDto.verified;
    const savedItem = await this.itemRepository.save(item);

    this.eventEmitter.emit('marketplace.item.verified', {
      itemId: savedItem.id,
      verified: verifyDto.verified,
      moderatorId,
      reason: verifyDto.reason,
    });

    return savedItem;
  }

  // ==================== VERSION MANAGEMENT ====================

  async createVersion(
    itemId: string,
    versionData: {
      version: string;
      changelog?: string;
      configuration?: Record<string, any>;
      schema?: Record<string, any>;
      compatibility?: Record<string, any>;
      isLatest?: boolean;
      isStable?: boolean;
    },
  ): Promise<AiAgentMarketplaceVersion> {
    const item = await this.itemRepository.findOne({ where: { id: itemId } });

    if (!item) {
      throw new NotFoundException(`Marketplace item ${itemId} not found`);
    }

    // If this is the latest version, mark previous latest as not latest
    if (versionData.isLatest) {
      await this.versionRepository.update(
        { itemId, isLatest: true },
        { isLatest: false },
      );
    }

    const version = this.versionRepository.create({
      itemId,
      version: versionData.version,
      changelog: versionData.changelog,
      configuration: versionData.configuration || item.configuration,
      schema: versionData.schema || item.schema,
      compatibility: versionData.compatibility || item.compatibility,
      isLatest: versionData.isLatest || false,
      isStable: versionData.isStable || false,
    });

    return this.versionRepository.save(version);
  }

  async getVersions(itemId: string): Promise<AiAgentMarketplaceVersion[]> {
    return this.versionRepository.find({
      where: { itemId },
      order: { createdAt: 'DESC' },
    });
  }

  async getVersion(itemId: string, version: string): Promise<AiAgentMarketplaceVersion> {
    const ver = await this.versionRepository.findOne({
      where: { itemId, version },
    });

    if (!ver) {
      throw new NotFoundException(`Version ${version} not found for item ${itemId}`);
    }

    return ver;
  }

  // ==================== INSTALLATION MANAGEMENT ====================

  async installItem(
    itemId: string,
    installDto: InstallItemDto,
    organizationId: string,
    userId: string,
  ): Promise<AiAgentMarketplaceInstallation> {
    const item = await this.getItem(itemId, organizationId);

    if (item.status !== MarketplaceItemStatus.PUBLISHED) {
      throw new BadRequestException('Only published items can be installed');
    }

    // Check if already installed
    const existingInstallation = await this.installationRepository.findOne({
      where: { itemId, organizationId, status: 'active' },
    });

    if (existingInstallation) {
      throw new ConflictException('Item is already installed in this organization');
    }

    // Check license compatibility
    if (item.licenseType !== LicenseType.FREE) {
      const purchase = await this.purchaseRepository.findOne({
        where: { itemId, organizationId, status: 'completed' },
      });

      if (!purchase) {
        throw new ForbiddenException('This item requires a purchase before installation');
      }

      // Check subscription validity
      if (purchase.subscriptionEndsAt && purchase.subscriptionEndsAt < new Date()) {
        throw new ForbiddenException('Subscription has expired. Please renew to continue using this item.');
      }
    }

    const installation = this.installationRepository.create({
      itemId,
      organizationId,
      userId,
      version: installDto.version || item.version,
      configuration: { ...item.configuration, ...installDto.configuration },
      customizations: installDto.customizations || {},
      status: 'active',
      installedAt: new Date(),
      lastUsedAt: new Date(),
    });

    const savedInstallation = await this.installationRepository.save(installation);

    // Update item stats
    await this.itemRepository.increment({ id: itemId }, 'installCount', 1);
    await this.itemRepository.increment({ id: itemId }, 'downloadCount', 1);

    // Create agent/workflow from template if applicable
    if (item.type === MarketplaceItemType.AGENT_TEMPLATE || item.type === MarketplaceItemType.WORKFLOW_TEMPLATE) {
      await this.createAgentFromTemplate(item, savedInstallation, organizationId, userId);
    }

    this.eventEmitter.emit('marketplace.item.installed', {
      installationId: savedInstallation.id,
      itemId,
      organizationId,
      userId,
      version: savedInstallation.version,
    });

    await this.notificationsService.create({
      type: 'marketplace_item_installed',
      title: 'Marketplace Item Installed',
      message: `Item "${item.name}" has been successfully installed`,
      userId,
      action_data: { organizationId, installationId: savedInstallation.id, itemId },
    });

    return savedInstallation;
  }

  private async createAgentFromTemplate(
    item: AiAgentMarketplaceItem,
    installation: AiAgentMarketplaceInstallation,
    organizationId: string,
    userId: string,
  ): Promise<void> {
    try {
      if (item.type === MarketplaceItemType.AGENT_TEMPLATE) {
        await this.orchestrationService.createAgent(
          {
            name: `${item.name} (from marketplace)`,
            description: item.description,
            type: item.configuration?.agentType || 'custom',
            configuration: installation.configuration,
            tools: item.configuration?.defaultTools || [],
            memoryConfig: item.configuration?.defaultMemoryConfig || {},
            guardrails: item.configuration?.defaultGuardrails || {},
          },
          organizationId,
          userId,
        );
      } else if (item.type === MarketplaceItemType.WORKFLOW_TEMPLATE) {
        // Create workflow from template
        // This would integrate with the workflow engine
      }
    } catch (error) {
      this.logger.error(`Failed to create agent/workflow from template: ${error.message}`);
      installation.status = 'error';
      installation.errorInfo = { message: error.message, stack: error.stack };
      await this.installationRepository.save(installation);
    }
  }

  async uninstallItem(itemId: string, organizationId: string, userId: string): Promise<void> {
    const installation = await this.installationRepository.findOne({
      where: { itemId, organizationId, status: 'active' },
    });

    if (!installation) {
      throw new NotFoundException('Item is not installed in this organization');
    }

    installation.status = 'uninstalled';
    installation.uninstalledAt = new Date();
    await this.installationRepository.save(installation);

    // Update item stats
    await this.itemRepository.decrement({ id: itemId }, 'installCount', 1);

    this.eventEmitter.emit('marketplace.item.uninstalled', {
      installationId: installation.id,
      itemId,
      organizationId,
      userId,
    });
  }

  async getInstallations(organizationId: string, userId?: string): Promise<AiAgentMarketplaceInstallation[]> {
    const query = this.installationRepository.createQueryBuilder('installation')
      .leftJoinAndSelect('installation.item', 'item')
      .where('installation.organizationId = :organizationId', { organizationId });

    if (userId) {
      query.andWhere('installation.userId = :userId', { userId });
    }

    return query.orderBy('installation.installedAt', 'DESC').getMany();
  }

  async getInstallation(itemId: string, organizationId: string): Promise<AiAgentMarketplaceInstallation> {
    const installation = await this.installationRepository.findOne({
      where: { itemId, organizationId },
      relations: ['item'],
    });

    if (!installation) {
      throw new NotFoundException('Installation not found');
    }

    return installation;
  }

  async findInstallationById(id: string): Promise<AiAgentMarketplaceInstallation | null> {
    return this.installationRepository.findOne({
      where: { id },
      relations: ['item'],
    });
  }

  async updateInstallationUsage(itemId: string, organizationId: string): Promise<void> {
    await this.installationRepository
      .createQueryBuilder()
      .update(AiAgentMarketplaceInstallation)
      .set({
        usageCount: () => 'usage_count + 1',
        lastUsedAt: new Date(),
      })
      .where('itemId = :itemId', { itemId })
      .andWhere('organizationId = :organizationId', { organizationId })
      .andWhere('status = :status', { status: 'active' })
      .execute();
  }

  // ==================== REVIEW MANAGEMENT ====================

  async createReview(
    itemId: string,
    createReviewDto: CreateReviewDto,
    organizationId: string,
    userId: string,
  ): Promise<AiAgentMarketplaceReview> {
    const item = await this.getItem(itemId, organizationId);

    if (!item.allowReviews) {
      throw new BadRequestException('Reviews are not allowed for this item');
    }

    // Check if user has installed the item (verified purchase)
    const installation = await this.installationRepository.findOne({
      where: { itemId, organizationId, userId },
    });

    // Check if user already reviewed
    const existingReview = await this.reviewRepository.findOne({
      where: { itemId, userId },
    });

    if (existingReview) {
      throw new ConflictException('You have already reviewed this item');
    }

    const review = this.reviewRepository.create({
      ...createReviewDto,
      itemId,
      userId,
      isVerifiedPurchase: !!installation,
      status: ReviewStatus.PENDING,
    });

    const savedReview = await this.reviewRepository.save(review);

    // Update item rating
    await this.updateItemRating(itemId);

    this.eventEmitter.emit('marketplace.review.created', {
      reviewId: savedReview.id,
      itemId,
      organizationId,
      userId,
      rating: savedReview.rating,
    });

    return savedReview;
  }

  async updateReview(
    reviewId: string,
    updateReviewDto: UpdateReviewDto,
    userId: string,
  ): Promise<AiAgentMarketplaceReview> {
    const review = await this.reviewRepository.findOne({ where: { id: reviewId } });

    if (!review) {
      throw new NotFoundException(`Review ${reviewId} not found`);
    }

    if (review.userId !== userId) {
      throw new ForbiddenException('Not authorized to update this review');
    }

    Object.assign(review, updateReviewDto);
    const savedReview = await this.reviewRepository.save(review);

    // Update item rating
    await this.updateItemRating(review.itemId);

    return savedReview;
  }

  async deleteReview(reviewId: string, userId: string): Promise<void> {
    const review = await this.reviewRepository.findOne({ where: { id: reviewId } });

    if (!review) {
      throw new NotFoundException(`Review ${reviewId} not found`);
    }

    if (review.userId !== userId) {
      throw new ForbiddenException('Not authorized to delete this review');
    }

    const itemId = review.itemId;
    await this.reviewRepository.remove(review);

    // Update item rating
    await this.updateItemRating(itemId);
  }

  async moderateReview(reviewId: string, status: ReviewStatus, moderatorId: string, notes?: string): Promise<AiAgentMarketplaceReview> {
    const review = await this.reviewRepository.findOne({ where: { id: reviewId } });

    if (!review) {
      throw new NotFoundException(`Review ${reviewId} not found`);
    }

    review.status = status;
    review.moderatorId = moderatorId;
    review.moderationNotes = notes;
    review.moderatedAt = new Date();

    const savedReview = await this.reviewRepository.save(review);

    // Update item rating
    await this.updateItemRating(review.itemId);

    return savedReview;
  }

  async getReviews(itemId: string, organizationId?: string, status?: ReviewStatus): Promise<AiAgentMarketplaceReview[]> {
    const query = this.reviewRepository.createQueryBuilder('review')
      .leftJoinAndSelect('review.user', 'user')
      .where('review.itemId = :itemId', { itemId });

    if (organizationId) {
      query.andWhere('(review.user.organizationId = :organizationId OR review.isVerifiedPurchase = true)', { organizationId });
    }

    if (status) {
      query.andWhere('review.status = :status', { status });
    } else if (!organizationId) {
      query.andWhere('review.status = :approved', { approved: ReviewStatus.APPROVED });
    }

    return query.orderBy('review.createdAt', 'DESC').getMany();
  }

  private async updateItemRating(itemId: string): Promise<void> {
    const reviews = await this.reviewRepository.find({
      where: { itemId, status: ReviewStatus.APPROVED },
    });

    if (reviews.length === 0) {
      await this.itemRepository.update(itemId, { averageRating: 0, reviewCount: 0 });
      return;
    }

    const totalRating = reviews.reduce((sum, r) => sum + r.rating, 0);
    const averageRating = totalRating / reviews.length;

    await this.itemRepository.update(itemId, {
      averageRating: Math.round(averageRating * 100) / 100,
      reviewCount: reviews.length,
    });
  }

  // ==================== FAVORITES ====================

  async toggleFavorite(itemId: string, organizationId: string, userId: string): Promise<{ favorited: boolean }> {
    const item = await this.getItem(itemId, organizationId);

    const existingFavorite = await this.favoriteRepository.findOne({
      where: { itemId, userId },
    });

    if (existingFavorite) {
      await this.favoriteRepository.remove(existingFavorite);
      await this.itemRepository.decrement({ id: itemId }, 'favoriteCount', 1);
      return { favorited: false };
    }

    const favorite = this.favoriteRepository.create({
      itemId,
      userId,
      organizationId,
    });

    await this.favoriteRepository.save(favorite);
    await this.itemRepository.increment({ id: itemId }, 'favoriteCount', 1);

    this.eventEmitter.emit('marketplace.item.favorited', {
      itemId,
      userId,
      organizationId,
    });

    return { favorited: true };
  }

  async getFavorites(organizationId: string, userId: string): Promise<AiAgentMarketplaceFavorite[]> {
    return this.favoriteRepository.find({
      where: { userId, organizationId },
      relations: ['item', 'item.organization'],
      order: { createdAt: 'DESC' },
    });
  }

  async isFavorited(itemId: string, userId: string): Promise<boolean> {
    const favorite = await this.favoriteRepository.findOne({
      where: { itemId, userId },
    });
    return !!favorite;
  }

  // ==================== COLLECTIONS ====================

  async createCollection(
    createCollectionDto: CreateCollectionDto,
    organizationId: string,
    userId: string,
  ): Promise<AiAgentMarketplaceCollection> {
    const collection = this.collectionRepository.create({
      ...createCollectionDto,
      organizationId,
      userId,
    });

    return this.collectionRepository.save(collection);
  }

  async getCollections(organizationId: string, userId?: string, isPublic?: boolean): Promise<AiAgentMarketplaceCollection[]> {
    const query = this.collectionRepository.createQueryBuilder('collection')
      .leftJoinAndSelect('collection.items', 'items')
      .leftJoinAndSelect('items.item', 'item')
      .where('collection.organizationId = :organizationId', { organizationId });

    if (userId) {
      query.andWhere('collection.userId = :userId', { userId });
    }

    if (isPublic !== undefined) {
      query.andWhere('collection.isPublic = :isPublic', { isPublic });
    }

    return query.orderBy('collection.createdAt', 'DESC').getMany();
  }

  async addToCollection(
    collectionId: string,
    addToCollectionDto: AddToCollectionDto,
    organizationId: string,
    userId: string,
  ): Promise<AiAgentMarketplaceCollectionItem> {
    const collection = await this.collectionRepository.findOne({
      where: { id: collectionId, organizationId },
    });

    if (!collection) {
      throw new NotFoundException(`Collection ${collectionId} not found`);
    }

    if (collection.userId !== userId && !collection.isPublic) {
      throw new ForbiddenException('Not authorized to add to this collection');
    }

    const item = await this.getItem(addToCollectionDto.itemId, organizationId);

    const existingItem = await this.collectionItemRepository.findOne({
      where: { collectionId, itemId: addToCollectionDto.itemId },
    });

    if (existingItem) {
      throw new ConflictException('Item is already in this collection');
    }

    const collectionItem = this.collectionItemRepository.create({
      collectionId,
      itemId: addToCollectionDto.itemId,
      sortOrder: addToCollectionDto.sortOrder || 0,
      notes: addToCollectionDto.notes,
    });

    return this.collectionItemRepository.save(collectionItem);
  }

  async removeFromCollection(collectionId: string, itemId: string, userId: string): Promise<void> {
    const collection = await this.collectionRepository.findOne({ where: { id: collectionId } });

    if (!collection) {
      throw new NotFoundException(`Collection ${collectionId} not found`);
    }

    if (collection.userId !== userId) {
      throw new ForbiddenException('Not authorized to remove from this collection');
    }

    await this.collectionItemRepository.delete({ collectionId, itemId });
  }

  // ==================== PURCHASES ====================

  async purchaseItem(
    itemId: string,
    purchaseDto: PurchaseItemDto,
    organizationId: string,
    userId: string,
  ): Promise<AiAgentMarketplacePurchase> {
    const item = await this.getItem(itemId, organizationId);

    if (item.licenseType === LicenseType.FREE) {
      throw new BadRequestException('This item is free and does not require purchase');
    }

    // Check for existing active purchase
    const existingPurchase = await this.purchaseRepository.findOne({
      where: { itemId, organizationId, status: 'completed' },
    });

    if (existingPurchase && existingPurchase.subscriptionEndsAt && existingPurchase.subscriptionEndsAt > new Date()) {
      throw new ConflictException('You already have an active subscription for this item');
    }

    let amount = 0;
    let subscriptionStartsAt: Date | undefined;
    let subscriptionEndsAt: Date | undefined;

    switch (purchaseDto.licenseType) {
      case LicenseType.PAID:
        amount = item.price;
        break;
      case LicenseType.SUBSCRIPTION:
        amount = purchaseDto.pricingTier?.price || item.subscriptionPriceMonthly || 0;
        subscriptionStartsAt = new Date();
        subscriptionEndsAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000); // 30 days
        break;
      case LicenseType.ENTERPRISE:
        amount = purchaseDto.pricingTier?.price || item.price;
        subscriptionStartsAt = new Date();
        subscriptionEndsAt = new Date(Date.now() + 365 * 24 * 60 * 60 * 1000); // 1 year
        break;
    }

    const purchase = this.purchaseRepository.create({
      itemId,
      organizationId,
      userId,
      licenseType: purchaseDto.licenseType,
      amount,
      currency: item.currency,
      pricingTier: purchaseDto.pricingTier,
      subscriptionStartsAt,
      subscriptionEndsAt,
      autoRenew: purchaseDto.autoRenew || false,
      status: 'pending',
      paymentDetails: purchaseDto.paymentDetails,
    });

    const savedPurchase = await this.purchaseRepository.save(purchase);

    // In a real implementation, this would integrate with a payment processor
    // For now, we'll simulate successful payment
    await this.processPayment(savedPurchase.id);

    return savedPurchase;
  }

  private async processPayment(purchaseId: string): Promise<void> {
    const purchase = await this.purchaseRepository.findOne({ where: { id: purchaseId } });

    if (!purchase) return;

    // Simulate payment processing
    purchase.status = 'completed';
    purchase.transactionId = `txn_${crypto.randomBytes(16).toString('hex')}`;
    await this.purchaseRepository.save(purchase);

    this.eventEmitter.emit('marketplace.purchase.completed', {
      purchaseId: purchase.id,
      itemId: purchase.itemId,
      organizationId: purchase.organizationId,
      userId: purchase.userId,
      amount: purchase.amount,
      licenseType: purchase.licenseType,
    });
  }

  async getPurchases(organizationId: string, userId?: string): Promise<AiAgentMarketplacePurchase[]> {
    const query = this.purchaseRepository.createQueryBuilder('purchase')
      .leftJoinAndSelect('purchase.item', 'item')
      .where('purchase.organizationId = :organizationId', { organizationId });

    if (userId) {
      query.andWhere('purchase.userId = :userId', { userId });
    }

    return query.orderBy('purchase.createdAt', 'DESC').getMany();
  }

  // ==================== ANALYTICS ====================

  async trackEvent(
    eventDto: MarketplaceAnalyticsEventDto,
    organizationId?: string,
    userId?: string,
  ): Promise<void> {
    const event = this.analyticsRepository.create({
      ...eventDto,
      organizationId,
      userId,
    });

    await this.analyticsRepository.save(event);

    // Update item view count for view events
    if (eventDto.eventType === 'view' && eventDto.itemId) {
      await this.itemRepository.increment({ id: eventDto.itemId }, 'viewCount', 1);
    }
  }

  async getItemAnalytics(itemId: string, organizationId: string, days = 30): Promise<any> {
    const cutoffDate = new Date(Date.now() - days * 24 * 60 * 60 * 1000);

    const events = await this.analyticsRepository
      .createQueryBuilder('event')
      .where('event.itemId = :itemId', { itemId })
      .andWhere('event.createdAt >= :cutoffDate', { cutoffDate })
      .getMany();

    const eventCounts = events.reduce((acc, event) => {
      acc[event.eventType] = (acc[event.eventType] || 0) + 1;
      return acc;
    }, {} as Record<string, number>);

    const installations = await this.installationRepository.count({
      where: { itemId, organizationId },
    });

    const purchases = await this.purchaseRepository.count({
      where: { itemId, organizationId, status: 'completed' },
    });

    const revenue = await this.purchaseRepository
      .createQueryBuilder('purchase')
      .where('purchase.itemId = :itemId', { itemId })
      .andWhere('purchase.organizationId = :organizationId', { organizationId })
      .andWhere('purchase.status = :status', { status: 'completed' })
      .select('SUM(purchase.amount)', 'total')
      .getRawOne();

    return {
      eventCounts,
      installations,
      purchases,
      revenue: parseFloat(revenue?.total || '0'),
      periodDays: days,
    };
  }

  async getMarketplaceStats(organizationId?: string): Promise<any> {
    const query = this.itemRepository.createQueryBuilder('item');

    if (organizationId) {
      query.where('item.organizationId = :organizationId', { organizationId });
    }

    const totalItems = await query.getCount();
    const publishedItems = await query.clone().andWhere('item.status = :status', { status: MarketplaceItemStatus.PUBLISHED }).getCount();

    const itemsByType = await query
      .clone()
      .select('item.type', 'type')
      .addSelect('COUNT(*)', 'count')
      .groupBy('item.type')
      .getRawMany();

    const itemsByCategory = await query
      .clone()
      .select('item.category', 'category')
      .addSelect('COUNT(*)', 'count')
      .where('item.category IS NOT NULL')
      .groupBy('item.category')
      .getRawMany();

    const itemsByLicense = await query
      .clone()
      .select('item.licenseType', 'licenseType')
      .addSelect('COUNT(*)', 'count')
      .groupBy('item.licenseType')
      .getRawMany();

    const topItems = await query
      .clone()
      .where('item.status = :status', { status: MarketplaceItemStatus.PUBLISHED })
      .orderBy('item.installCount', 'DESC')
      .take(10)
      .getMany();

    const totalDownloads = await query
      .clone()
      .select('SUM(item.downloadCount)', 'total')
      .getRawOne();

    const totalInstalls = await query
      .clone()
      .select('SUM(item.installCount)', 'total')
      .getRawOne();

    const totalReviews = await this.reviewRepository.count();
    const avgRating = await this.reviewRepository
      .createQueryBuilder('review')
      .where('review.status = :status', { status: ReviewStatus.APPROVED })
      .select('AVG(review.rating)', 'avg')
      .getRawOne();

    return {
      totalItems,
      publishedItems,
      totalDownloads: parseInt(totalDownloads?.total || '0'),
      totalInstalls: parseInt(totalInstalls?.total || '0'),
      totalReviews,
      averageRating: parseFloat(avgRating?.avg || '0'),
      itemsByType: itemsByType.reduce((acc, item) => ({ ...acc, [item.type]: parseInt(item.count) }), {}),
      itemsByCategory: itemsByCategory.reduce((acc, item) => ({ ...acc, [item.category]: parseInt(item.count) }), {}),
      itemsByLicense: itemsByLicense.reduce((acc, item) => ({ ...acc, [item.licenseType]: parseInt(item.count) }), {}),
      topItems: topItems.slice(0, 10),
    };
  }

  // ==================== SEARCH & DISCOVERY ====================

  async searchItems(
    query: string,
    filters: {
      type?: MarketplaceItemType;
      category?: string;
      tags?: string[];
      licenseType?: LicenseType;
      minPrice?: number;
      maxPrice?: number;
      minRating?: number;
    } = {},
    organizationId?: string,
    page = 1,
    limit = 20,
  ): Promise<{ data: AiAgentMarketplaceItem[]; total: number }> {
    const qb = this.itemRepository.createQueryBuilder('item')
      .leftJoinAndSelect('item.organization', 'organization')
      .where('item.deletedAt IS NULL')
      .andWhere('item.status = :status', { status: MarketplaceItemStatus.PUBLISHED });

    if (organizationId) {
      qb.andWhere('(item.organizationId = :organizationId OR item.isPublic = true)', { organizationId });
    } else {
      qb.andWhere('item.isPublic = true');
    }

    if (query) {
      qb.andWhere(
        new Brackets((qb) => {
          qb.where('item.name ILIKE :query', { query: `%${query}%` })
            .orWhere('item.description ILIKE :query', { query: `%${query}%` })
            .orWhere('item.tags && :tags', { tags: query.split(' ') });
        }),
      );
    }

    if (filters.type) {
      qb.andWhere('item.type = :type', { type: filters.type });
    }

    if (filters.category) {
      qb.andWhere('item.category = :category', { category: filters.category });
    }

    if (filters.tags && filters.tags.length > 0) {
      qb.andWhere('item.tags && :tags', { tags: filters.tags });
    }

    if (filters.licenseType) {
      qb.andWhere('item.licenseType = :licenseType', { licenseType: filters.licenseType });
    }

    if (filters.minPrice !== undefined) {
      qb.andWhere('item.price >= :minPrice', { minPrice: filters.minPrice });
    }

    if (filters.maxPrice !== undefined) {
      qb.andWhere('item.price <= :maxPrice', { maxPrice: filters.maxPrice });
    }

    if (filters.minRating !== undefined) {
      qb.andWhere('item.averageRating >= :minRating', { minRating: filters.minRating });
    }

    qb.orderBy('item.installCount', 'DESC')
      .addOrderBy('item.averageRating', 'DESC')
      .skip((page - 1) * limit)
      .take(limit);

    const [items, total] = await qb.getManyAndCount();

    return { data: items, total };
  }

  async getRecommendations(organizationId: string, userId: string, limit = 10): Promise<AiAgentMarketplaceItem[]> {
    // Get user's installed items
    const installations = await this.installationRepository.find({
      where: { organizationId, userId, status: 'active' },
      relations: ['item'],
    });

    const installedItemTypes = installations.map(i => i.item.type);
    const installedCategories = installations.map(i => i.item.category).filter(Boolean);

    // Find similar items
    const qb = this.itemRepository.createQueryBuilder('item')
      .leftJoinAndSelect('item.organization', 'organization')
      .where('item.status = :status', { status: MarketplaceItemStatus.PUBLISHED })
      .andWhere('item.isPublic = true')
      .andWhere('item.organizationId != :organizationId', { organizationId })
      .andWhere('item.id NOT IN (:...excludedIds)', {
        excludedIds: installations.map(i => i.itemId).length > 0 ? installations.map(i => i.itemId) : ['00000000-0000-0000-0000-000000000000'],
      });

    if (installedItemTypes.length > 0) {
      qb.andWhere('item.type IN (:...types)', { types: installedItemTypes });
    }

    if (installedCategories.length > 0) {
      qb.orWhere('item.category IN (:...categories)', { categories: installedCategories });
    }

    qb.orderBy('item.averageRating', 'DESC')
      .addOrderBy('item.installCount', 'DESC')
      .take(limit);

    return qb.getMany();
  }

  async getFeaturedItems(limit = 10): Promise<AiAgentMarketplaceItem[]> {
    return this.itemRepository.find({
      where: {
        status: MarketplaceItemStatus.PUBLISHED,
        isFeatured: true,
        isPublic: true,
      },
      relations: ['organization'],
      order: { averageRating: 'DESC', installCount: 'DESC' },
      take: limit,
    });
  }

  async getCategories(): Promise<Array<{ category: string; count: number }>> {
    const results = await this.itemRepository
      .createQueryBuilder('item')
      .select('item.category', 'category')
      .addSelect('COUNT(*)', 'count')
      .where('item.category IS NOT NULL')
      .andWhere('item.status = :status', { status: MarketplaceItemStatus.PUBLISHED })
      .andWhere('item.isPublic = true')
      .groupBy('item.category')
      .orderBy('count', 'DESC')
      .getRawMany();

    return results.map(r => ({ category: r.category, count: parseInt(r.count) }));
  }

  // ==================== SCHEDULED TASKS ====================

  @Cron(CronExpression.EVERY_DAY_AT_MIDNIGHT)
  async checkSubscriptionExpirations(): Promise<void> {
    const expiringPurchases = await this.purchaseRepository.find({
      where: {
        status: 'completed',
        autoRenew: true,
        subscriptionEndsAt: MoreThanOrEqual(new Date()),
      },
    });

    for (const purchase of expiringPurchases) {
      const daysUntilExpiry = Math.ceil(
        (purchase.subscriptionEndsAt!.getTime() - Date.now()) / (1000 * 60 * 60 * 24),
      );

      if (daysUntilExpiry <= 7) {
        await this.notificationsService.create({
          type: 'marketplace_subscription_expiring',
          title: 'Subscription Expiring Soon',
          message: `Your subscription for "${purchase.item.name}" expires in ${daysUntilExpiry} days`,
          userId: purchase.userId,
          action_data: { organizationId: purchase.organizationId, purchaseId: purchase.id, daysUntilExpiry },
        });
      }
    }
  }

  @Cron(CronExpression.EVERY_HOUR)
  async updatePopularityScores(): Promise<void> {
    // This would update trending/popularity scores based on recent activity
    this.logger.debug('Updating marketplace popularity scores...');
  }
}