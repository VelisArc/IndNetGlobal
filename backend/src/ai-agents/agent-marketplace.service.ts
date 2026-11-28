import { forwardRef, Inject, Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { ConfigService } from '@nestjs/config';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In, LessThan, MoreThan } from 'typeorm';
import { AgentMarketplaceListing, ListingStatus, PricingModel } from './entities/agent-marketplace-listing.entity';
import { Agent, AgentStatus } from './entities/agent.entity';
import { AgentTemplate } from './entities/agent-template.entity';
import { AiAgentsService } from './ai-agents.service';

export interface MarketplaceSearchParams {
  query?: string;
  category?: string;
  pricingModel?: PricingModel;
  minRating?: number;
  tags?: string[];
  publisherId?: string;
  verified?: boolean;
  official?: boolean;
  limit?: number;
  offset?: number;
  sortBy?: 'relevance' | 'rating' | 'downloads' | 'updated' | 'price';
  sortOrder?: 'asc' | 'desc';
}

export interface MarketplaceListingResult {
  listing: any;
  relevanceScore: number;
}

export interface InstallParams {
  listingId: string;
  organizationId: string;
  installedBy: string;
  parameters?: Record<string, any>;
  autoDeploy?: boolean;
}

export interface InstallResult {
  agentId: string;
  listingId: string;
  status: 'pending' | 'installing' | 'installed' | 'failed';
  message: string;
  agent?: any;
}

export interface PublisherStats {
  totalListings: number;
  publishedListings: number;
  totalDownloads: number;
  totalRevenue: number;
  averageRating: number;
  totalReviews: number;
}

export interface MarketplaceStats {
  totalListings: number;
  publishedListings: number;
  totalPublishers: number;
  totalDownloads: number;
  totalRevenue: number;
  categories: Record<string, number>;
  pricingModels: Record<string, number>;
  avgRating: number;
}

export interface ReviewParams {
  listingId: string;
  userId: string;
  rating: number;
  title: string;
  content: string;
  pros?: string[];
  cons?: string[];
  version: string;
}

export interface ReviewResponseParams {
  reviewId: string;
  userId: string;
  content: string;
}

export interface ListingUpdateParams {
  name?: string;
  description?: string;
  shortDescription?: string;
  category?: string;
  tags?: string[];
  pricing?: any;
  requirements?: any;
  screenshots?: any[];
  videos?: any[];
  documentation?: any[];
  changelog?: any[];
}

@Injectable()
export class AgentMarketplaceService implements OnModuleInit {
  private readonly logger = new Logger(AgentMarketplaceService.name);

  constructor(
    @InjectRepository(AgentMarketplaceListing)
    private readonly listingRepository: Repository<AgentMarketplaceListing>,
    @InjectRepository(Agent)
    private readonly agentRepository: Repository<Agent>,
    @InjectRepository(AgentTemplate)
    private readonly templateRepository: Repository<AgentTemplate>,
    private readonly configService: ConfigService,
    private readonly eventEmitter: EventEmitter2,
    @Inject(forwardRef(() => AiAgentsService))
    private readonly aiAgentsService: AiAgentsService,
  ) {}

  async onModuleInit() {
    this.logger.log('Agent Marketplace Service initialized');
  }

  // ============ LISTING MANAGEMENT ============

  async publish(data: {
    publisherId: string;
    organizationId?: string;
    name: string;
    version: string;
    description: string;
    shortDescription?: string;
    category: string;
    tags?: string[];
    pricingModel: PricingModel;
    pricing: any;
    agentTemplateId?: string;
    agentConfig?: any;
    requirements?: any;
    screenshots?: any[];
    videos?: any[];
    documentation?: any[];
    changelog?: any[];
  }): Promise<any> {
    // Validate pricing configuration
    this.validatePricing(data.pricingModel, data.pricing);

    const listing = this.listingRepository.create({
      id: randomUUID(),
      publisherId: data.publisherId,
      organizationId: data.organizationId,
      name: data.name,
      version: data.version,
      description: data.description,
      shortDescription: data.shortDescription,
      category: data.category,
      tags: data.tags || [],
      pricingModel: data.pricingModel,
      pricing: data.pricing,
      agentTemplateId: data.agentTemplateId,
      agentConfig: data.agentConfig,
      requirements: data.requirements,
      screenshots: data.screenshots || [],
      videos: data.videos || [],
      documentation: data.documentation || [],
      changelog: data.changelog || [],
      status: ListingStatus.PENDING_REVIEW,
      metadata: {},
    });

    const saved = await this.listingRepository.save(listing);

    // Notify reviewers
    this.eventEmitter.emit('marketplace.listing.submitted', { listingId: saved.id });

    this.logger.log(`Marketplace listing submitted: ${saved.name} (${saved.id})`);
    return saved;
  }

  private validatePricing(model: PricingModel, pricing: any): void {
    if (!pricing) throw new Error('Pricing configuration is required');

    switch (model) {
      case PricingModel.FREE:
        if (pricing.basePrice && pricing.basePrice > 0) {
          throw new Error('Free listings cannot have a base price');
        }
        break;
      case PricingModel.ONE_TIME:
        if (!pricing.basePrice || pricing.basePrice <= 0) {
          throw new Error('One-time pricing requires a positive base price');
        }
        break;
      case PricingModel.SUBSCRIPTION:
        if (!pricing.basePrice || pricing.basePrice <= 0) {
          throw new Error('Subscription pricing requires a positive base price');
        }
        if (!pricing.billingCycle || !['monthly', 'quarterly', 'yearly'].includes(pricing.billingCycle)) {
          throw new Error('Subscription requires a valid billing cycle');
        }
        break;
      case PricingModel.USAGE_BASED:
        if (!pricing.basePrice || pricing.basePrice < 0) {
          throw new Error('Usage-based pricing requires a base price');
        }
        break;
      case PricingModel.TIERED:
        if (!pricing.tiers || pricing.tiers.length === 0) {
          throw new Error('Tiered pricing requires at least one tier');
        }
        break;
      case PricingModel.FREEMIUM:
        if (!pricing.basePrice || pricing.basePrice < 0) {
          throw new Error('Freemium pricing requires a base price for premium tier');
        }
        break;
    }
  }

  async getListing(id: string): Promise<any> {
    return this.listingRepository.findOne({ where: { id } });
  }

  async updateListing(listingId: string, updates: ListingUpdateParams, userId: string): Promise<any> {
    const listing = await this.getListing(listingId);
    if (!listing) throw new Error('Listing not found');

    // Verify ownership
    if (listing.publisherId !== userId) {
      throw new Error('Unauthorized to update this listing');
    }

    // Update fields
    Object.assign(listing, updates);
    listing.lastUpdatedAt = new Date();

    // If status was published, set to pending review
    if (listing.status === ListingStatus.PUBLISHED) {
      listing.status = ListingStatus.PENDING_REVIEW;
    }

    const saved = await this.listingRepository.save(listing);
    this.eventEmitter.emit('marketplace.listing.updated', { listingId: saved.id });
    return saved;
  }

  async deleteListing(listingId: string, userId: string): Promise<void> {
    const listing = await this.getListing(listingId);
    if (!listing) throw new Error('Listing not found');

    // Verify ownership
    if (listing.publisherId !== userId) {
      throw new Error('Unauthorized to delete this listing');
    }

    listing.status = ListingStatus.ARCHIVED;
    await this.listingRepository.save(listing);
  }

  async submitForReview(listingId: string, userId: string): Promise<any> {
    const listing = await this.getListing(listingId);
    if (!listing) throw new Error('Listing not found');

    if (listing.publisherId !== userId) {
      throw new Error('Unauthorized to submit this listing');
    }

    if (listing.status !== ListingStatus.DRAFT && listing.status !== ListingStatus.REJECTED) {
      throw new Error('Listing cannot be submitted for review in current state');
    }

    listing.status = ListingStatus.PENDING_REVIEW;
    const saved = await this.listingRepository.save(listing);

    this.eventEmitter.emit('marketplace.listing.submitted', { listingId: saved.id });
    return saved;
  }

  async approveListing(listingId: string, reviewerId: string): Promise<any> {
    const listing = await this.getListing(listingId);
    if (!listing) throw new Error('Listing not found');

    if (listing.status !== ListingStatus.PENDING_REVIEW) {
      throw new Error('Listing is not pending review');
    }

    listing.status = ListingStatus.APPROVED;
    listing.verified = true;
    listing.publishedAt = new Date();
    const saved = await this.listingRepository.save(listing);

    this.eventEmitter.emit('marketplace.listing.approved', { listingId: saved.id, reviewerId });
    return saved;
  }

  async rejectListing(listingId: string, reviewerId: string, reason: string): Promise<any> {
    const listing = await this.getListing(listingId);
    if (!listing) throw new Error('Listing not found');

    if (listing.status !== ListingStatus.PENDING_REVIEW) {
      throw new Error('Listing is not pending review');
    }

    listing.status = ListingStatus.REJECTED;
    listing.metadata = { ...listing.metadata, rejectionReason: reason, rejectedBy: reviewerId, rejectedAt: new Date() };
    const saved = await this.listingRepository.save(listing);

    this.eventEmitter.emit('marketplace.listing.rejected', { listingId: saved.id, reviewerId, reason });
    return saved;
  }

  async publishListing(listingId: string, publisherId: string): Promise<any> {
    const listing = await this.getListing(listingId);
    if (!listing) throw new Error('Listing not found');

    if (listing.status !== ListingStatus.APPROVED) {
      throw new Error('Listing must be approved before publishing');
    }

    if (listing.publisherId !== publisherId) {
      throw new Error('Unauthorized to publish this listing');
    }

    listing.status = ListingStatus.PUBLISHED;
    listing.publishedAt = new Date();
    const saved = await this.listingRepository.save(listing);

    this.eventEmitter.emit('marketplace.listing.published', { listingId: saved.id });
    return saved;
  }

  async unlistListing(listingId: string, publisherId: string): Promise<any> {
    const listing = await this.getListing(listingId);
    if (!listing) throw new Error('Listing not found');

    if (listing.publisherId !== publisherId) {
      throw new Error('Unauthorized to unlist this listing');
    }

    listing.status = ListingStatus.UNLISTED;
    const saved = await this.listingRepository.save(listing);

    this.eventEmitter.emit('marketplace.listing.unlisted', { listingId: saved.id });
    return saved;
  }

  // ============ SEARCH & DISCOVERY ============

  async search(params: MarketplaceSearchParams): Promise<MarketplaceListingResult[]> {
    const query = this.listingRepository.createQueryBuilder('l')
      .where('l.status = :status', { status: ListingStatus.PUBLISHED });

    if (params.query) {
      query.andWhere(
        '(l.name ILIKE :query OR l.description ILIKE :query OR l.shortDescription ILIKE :query)',
        { query: `%${params.query}%` }
      );
    }

    if (params.category) {
      query.andWhere('l.category = :category', { category: params.category });
    }

    if (params.pricingModel) {
      query.andWhere('l.pricingModel = :pricingModel', { pricingModel: params.pricingModel });
    }

    if (params.minRating) {
      query.andWhere('l.rating >= :minRating', { minRating: params.minRating });
    }

    if (params.tags && params.tags.length > 0) {
      query.andWhere('l.tags && :tags', { tags: params.tags });
    }

    if (params.publisherId) {
      query.andWhere('l.publisherId = :publisherId', { publisherId: params.publisherId });
    }

    if (params.verified !== undefined) {
      query.andWhere('l.verified = :verified', { verified: params.verified });
    }

    if (params.official !== undefined) {
      query.andWhere('l.official = :official', { official: params.official });
    }

    // Apply sorting
    const sortBy = params.sortBy || 'relevance';
    const sortOrder = params.sortOrder || 'desc';

    const sortMapping: Record<string, string> = {
      relevance: 'l.rating', // Would use search ranking
      rating: 'l.rating',
      downloads: 'l.downloadCount',
      updated: 'l.lastUpdatedAt',
      price: 'l.pricing->>\'basePrice\'',
    };

    const sortField = sortMapping[sortBy] || 'l.rating';
    query.orderBy(sortField, sortOrder.toUpperCase() as 'ASC' | 'DESC');

    if (params.limit) query.limit(params.limit);
    if (params.offset) query.offset(params.offset);

    const listings = await query.getMany();

    // Calculate relevance scores
    const results: MarketplaceListingResult[] = listings.map(listing => ({
      listing,
      relevanceScore: this.calculateRelevance(listing, params),
    }));

    // Sort by relevance if requested
    if (sortBy === 'relevance') {
      results.sort((a, b) => b.relevanceScore - a.relevanceScore);
    }

    return results;
  }

  private calculateRelevance(listing: any, params: MarketplaceSearchParams): number {
    let score = 0;

    // Rating factor
    score += (parseFloat(listing.rating) / 5) * 30;

    // Downloads factor
    score += Math.min(listing.downloadCount / 10000, 1) * 20;

    // Recency factor
    const daysSinceUpdate = (Date.now() - new Date(listing.lastUpdatedAt).getTime()) / (1000 * 60 * 60 * 24);
    score += Math.max(0, 20 - daysSinceUpdate / 30 * 20);

    // Verification bonus
    if (listing.verified) score += 10;
    if (listing.official) score += 15;

    // Query matching
    if (params.query) {
      const query = params.query.toLowerCase();
      if (listing.name.toLowerCase().includes(query)) score += 25;
      if (listing.description.toLowerCase().includes(query)) score += 10;
      if (listing.tags?.some((tag: string) => tag.toLowerCase().includes(query))) score += 5;
    }

    // Category match
    if (params.category && listing.category === params.category) {
      score += 15;
    }

    // Rating filter bonus
    if (params.minRating && parseFloat(listing.rating) >= params.minRating) {
      score += 10;
    }

    return Math.min(score, 100);
  }

  async getCategories(): Promise<Array<{ category: string; count: number }>> {
    const results = await this.listingRepository
      .createQueryBuilder('l')
      .where('l.status = :status', { status: ListingStatus.PUBLISHED })
      .select('l.category, COUNT(*) as count')
      .groupBy('l.category')
      .orderBy('count', 'DESC')
      .getRawMany();

    return results.map(r => ({ category: r.category, count: parseInt(r.count) }));
  }

  async getFeaturedListings(limit: number = 10): Promise<any[]> {
    return this.listingRepository.find({
      where: { status: ListingStatus.PUBLISHED, featured: true },
      order: { rating: 'DESC', downloadCount: 'DESC' },
      take: limit,
    });
  }

  async getTrendingListings(limit: number = 10, days: number = 7): Promise<any[]> {
    const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000);

    return this.listingRepository
      .createQueryBuilder('l')
      .where('l.status = :status', { status: ListingStatus.PUBLISHED })
      .andWhere('l.lastUpdatedAt >= :since', { since })
      .orderBy('l.downloadCount', 'DESC')
      .addOrderBy('l.rating', 'DESC')
      .limit(limit)
      .getMany();
  }

  // ============ INSTALLATION ============

  async install(data: InstallParams): Promise<InstallResult> {
    const listing = await this.getListing(data.listingId);
    if (!listing) throw new Error('Listing not found');

    if (listing.status !== ListingStatus.PUBLISHED) {
      throw new Error('Listing is not published');
    }

    // Check if already installed
    const existingAgent = await this.agentRepository
      .createQueryBuilder('agent')
      .where('agent.organizationId = :organizationId', { organizationId: data.organizationId })
      .andWhere("agent.metadata ->> 'listingId' = :listingId", { listingId: data.listingId })
      .getOne();

    if (existingAgent) {
      return {
        agentId: existingAgent.id,
        listingId: data.listingId,
        status: 'installed',
        message: 'Agent already installed',
        agent: existingAgent,
      };
    }

    // Create agent from listing
    const agent = await this.aiAgentsService.createAgent({
      organizationId: data.organizationId,
      createdBy: data.installedBy,
      name: listing.name,
      description: listing.description,
      type: listing.agentConfig?.type || 'autonomous',
      capabilities: listing.agentConfig?.capabilities || [],
      systemPrompt: listing.agentConfig?.systemPrompt,
      personality: listing.agentConfig?.personality,
      goals: listing.agentConfig?.goals,
      constraints: listing.agentConfig?.constraints,
      tools: listing.agentConfig?.tools,
      knowledgeBases: listing.agentConfig?.knowledgeBases,
      memoryConfig: listing.agentConfig?.memoryConfig,
      learningConfig: listing.agentConfig?.learningConfig,
      communicationConfig: listing.agentConfig?.communicationConfig,
      executionConfig: listing.agentConfig?.executionConfig,
      securityConfig: listing.agentConfig?.securityConfig,
      monitoringConfig: listing.agentConfig?.monitoringConfig,
      metadata: { listingId: listing.id, installedBy: data.installedBy },
    });

    // Update download count
    listing.downloadCount++;
    await this.listingRepository.save(listing);

    // Deploy if requested
    if (data.autoDeploy) {
      await this.aiAgentsService.deployAgent(agent.id);
    }

    this.eventEmitter.emit('marketplace.agent.installed', {
      agentId: agent.id,
      listingId: listing.id,
      organizationId: data.organizationId,
      installedBy: data.installedBy,
    });

    return {
      agentId: agent.id,
      listingId: data.listingId,
      status: 'installed',
      message: data.autoDeploy ? 'Agent installed and deployed' : 'Agent installed, ready to deploy',
      agent,
    };
  }

  async uninstall(agentId: string, organizationId: string, userId: string): Promise<void> {
    const agent = await this.agentRepository.findOne({
      where: { id: agentId, organizationId },
    });

    if (!agent) throw new Error('Agent not found');

    // Undeploy if deployed
    if (agent.status === 'active') {
      await this.aiAgentsService.undeployAgent(agentId);
    }

    // Delete agent
    await this.agentRepository.delete(agentId);

    this.eventEmitter.emit('marketplace.agent.uninstalled', { agentId, organizationId, userId });
  }

  async getInstalledAgents(organizationId: string): Promise<any[]> {
    return this.agentRepository
      .createQueryBuilder('agent')
      .where('agent.organizationId = :organizationId', { organizationId })
      .andWhere("agent.metadata ->> 'listingId' IS NOT NULL")
      .orderBy('agent.createdAt', 'DESC')
      .getMany();
  }

  // ============ REVIEWS & RATINGS ============

  async addReview(params: ReviewParams): Promise<any> {
    const listing = await this.getListing(params.listingId);
    if (!listing) throw new Error('Listing not found');

    // Check if user already reviewed
    const existingReview = listing.reviews?.find(r => r.userId === params.userId);
    if (existingReview) {
      throw new Error('User has already reviewed this listing');
    }

    const review = {
      id: `review-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
      userId: params.userId,
      userName: '', // Would fetch from user service
      rating: params.rating,
      title: params.title,
      content: params.content,
      pros: params.pros || [],
      cons: params.cons || [],
      version: params.version,
      verified: false, // Would verify purchase
      helpful: 0,
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    const reviews = listing.reviews || [];
    reviews.push(review);
    listing.reviews = reviews;

    // Update rating
    const totalRating = listing.reviews.reduce((sum, r) => sum + r.rating, 0);
    listing.rating = (totalRating / listing.reviews.length).toFixed(2);
    listing.reviewCount = listing.reviews.length;

    await this.listingRepository.save(listing);

    this.eventEmitter.emit('marketplace.review.added', { listingId: listing.id, reviewId: review.id });
    return review;
  }

  async respondToReview(params: ReviewResponseParams): Promise<any> {
    const listing = await this.listingRepository
      .createQueryBuilder('l')
      .where('l.reviews @> :review', { review: [{ id: params.reviewId }] })
      .getOne();

    if (!listing) throw new Error('Review not found');

    const review = listing.reviews?.find(r => r.id === params.reviewId);
    if (!review) throw new Error('Review not found');

    review.response = {
      content: params.content,
      authorId: params.userId,
      authorName: '', // Would fetch from user service
      createdAt: new Date(),
    };

    await this.listingRepository.save(listing);
    this.eventEmitter.emit('marketplace.review.responded', { listingId: listing.id, reviewId: params.reviewId });
    return review;
  }

  async markReviewHelpful(reviewId: string, userId: string): Promise<void> {
    // Would track helpful votes
  }

  // ============ STATISTICS ============

  async getPublisherStats(publisherId: string): Promise<PublisherStats> {
    const listings = await this.listingRepository.find({
      where: { publisherId },
    });

    const published = listings.filter(l => l.status === ListingStatus.PUBLISHED);
    const totalDownloads = published.reduce((sum, l) => sum + l.downloadCount, 0);
    const totalRevenue = published.reduce((sum, l) => sum + (l.pricing?.basePrice || 0) * l.downloadCount, 0);
    const avgRating = published.length > 0
      ? published.reduce((sum, l) => sum + parseFloat(l.rating), 0) / published.length
      : 0;
    const totalReviews = published.reduce((sum, l) => sum + l.reviewCount, 0);

    return {
      totalListings: listings.length,
      publishedListings: published.length,
      totalDownloads,
      totalRevenue,
      averageRating: avgRating,
      totalReviews,
    };
  }

  async getMarketplaceStats(): Promise<MarketplaceStats> {
    const published = await this.listingRepository.find({
      where: { status: ListingStatus.PUBLISHED },
    });

    const categories: Record<string, number> = {};
    const pricingModels: Record<string, number> = {};
    let totalDownloads = 0;
    let totalRevenue = 0;
    let totalRating = 0;

    for (const listing of published) {
      categories[listing.category] = (categories[listing.category] || 0) + 1;
      pricingModels[listing.pricingModel] = (pricingModels[listing.pricingModel] || 0) + 1;
      totalDownloads += listing.downloadCount;
      totalRevenue += (listing.pricing?.basePrice || 0) * listing.downloadCount;
      totalRating += parseFloat(listing.rating);
    }

    return {
      totalListings: await this.listingRepository.count(),
      publishedListings: published.length,
      totalPublishers: await this.listingRepository
        .createQueryBuilder('l')
        .select('COUNT(DISTINCT l.publisherId)')
        .where('l.status = :status', { status: ListingStatus.PUBLISHED })
        .getCount(),
      totalDownloads,
      totalRevenue,
      categories,
      pricingModels,
      avgRating: published.length > 0 ? totalRating / published.length : 0,
    };
  }

  async getListingAnalytics(listingId: string, fromDate?: Date, toDate?: Date): Promise<{
    views: number;
    downloads: number;
    downloadsOverTime: Array<{ date: string; count: number }>;
    conversionRate: number;
    revenue: number;
    geographicDistribution: Record<string, number>;
    referrers: Record<string, number>;
  }> {
    // Would integrate with analytics service
    return {
      views: 0,
      downloads: 0,
      downloadsOverTime: [],
      conversionRate: 0,
      revenue: 0,
      geographicDistribution: {},
      referrers: {},
    };
  }

  async getPublisherAnalytics(publisherId: string, fromDate?: Date, toDate?: Date): Promise<{
    totalListings: number;
    publishedListings: number;
    totalViews: number;
    totalDownloads: number;
    totalRevenue: number;
    avgRating: number;
    topListings: Array<{ listingId: string; name: string; downloads: number; revenue: number }>;
    downloadsOverTime: Array<{ date: string; count: number }>;
    revenueOverTime: Array<{ date: string; amount: number }>;
  }> {
    // Would integrate with analytics service
    return {
      totalListings: 0,
      publishedListings: 0,
      totalViews: 0,
      totalDownloads: 0,
      totalRevenue: 0,
      avgRating: 0,
      topListings: [],
      downloadsOverTime: [],
      revenueOverTime: [],
    };
  }
}
