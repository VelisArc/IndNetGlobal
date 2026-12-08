import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In, Between } from 'typeorm';
import { ConfigService } from '@nestjs/config';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Cron, CronExpression } from '@nestjs/schedule';

import { MarketplaceListing } from '../entities/marketplace-listing.entity';
import { ConnectorReview } from '../entities/connector-review.entity';
import { IntegrationTemplate } from '../entities/integration-template.entity';
import { Connector } from '../entities/connector.entity';

interface ListingFilters {
  category?: string;
  search?: string;
  tags?: string[];
  pricing?: 'free' | 'paid' | 'freemium';
  sortBy?: 'popularity' | 'rating' | 'recent' | 'alphabetical';
  page?: number;
  limit?: number;
}

interface MarketplaceStats {
  totalListings: number;
  byCategory: Record<string, number>;
  byPricing: Record<string, number>;
  totalInstalls: number;
  averageRating: number;
  topCategories: Array<{ category: string; count: number }>;
  recentActivity: Array<{ type: string; count: number; period: string }>;
}

@Injectable()
export class IntegrationMarketplaceService {
  private readonly logger = new Logger(IntegrationMarketplaceService.name);

  constructor(
    @InjectRepository(MarketplaceListing)
    private readonly listingRepo: Repository<MarketplaceListing>,
    @InjectRepository(ConnectorReview)
    private readonly reviewRepo: Repository<ConnectorReview>,
    @InjectRepository(IntegrationTemplate)
    private readonly templateRepo: Repository<IntegrationTemplate>,
    @InjectRepository(Connector)
    private readonly connectorRepo: Repository<Connector>,
    private readonly configService: ConfigService,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  async createListing(listing: Partial<MarketplaceListing>): Promise<MarketplaceListing> {
    const entity = this.listingRepo.create({
      ...listing,
      listingId: require('crypto').randomUUID(),
      status: 'draft',
    });

    return this.listingRepo.save(entity);
  }

  async publishListing(listingId: string): Promise<MarketplaceListing> {
    const listing = await this.listingRepo.findOne({ where: { listingId } });
    if (!listing) throw new Error(`Listing ${listingId} not found`);

    listing.status = 'published';
    listing.publishedAt = new Date();
    const saved = await this.listingRepo.save(listing);

    await this.eventEmitter.emitAsync('marketplace.listing.published', {
      listingId,
      connectorId: listing.connectorId,
      publisherId: listing.publisherId,
      timestamp: new Date(),
    });

    return saved;
  }

  async unpublishListing(listingId: string): Promise<MarketplaceListing> {
    const listing = await this.listingRepo.findOne({ where: { listingId } });
    if (!listing) throw new Error(`Listing ${listingId} not found`);

    listing.status = 'unpublished';
    return this.listingRepo.save(listing);
  }

  async getListing(listingId: string): Promise<MarketplaceListing | null> {
    return this.listingRepo.findOne({ where: { listingId } });
  }

  async getListings(filters: ListingFilters = {}): Promise<{ listings: MarketplaceListing[]; total: number }> {
    const query = this.listingRepo.createQueryBuilder('l')
      .where('l.status = :status', { status: 'published' });

    if (filters.category) {
      query.andWhere('l.category = :category', { category: filters.category });
    }

    if (filters.search) {
      query.andWhere('(l.title ILIKE :search OR l.description ILIKE :search)', { search: `%${filters.search}%` });
    }

    if (filters.tags?.length) {
      query.andWhere('l.tags && :tags', { tags: filters.tags });
    }

    if (filters.pricing) {
      query.andWhere('l.pricing->>\'type\' = :pricing', { pricing: filters.pricing });
    }

    const sortMap = {
      popularity: 'l.installCount',
      rating: 'l.rating',
      recent: 'l.publishedAt',
      alphabetical: 'l.title',
    };
    query.orderBy(sortMap[filters.sortBy || 'popularity'], 'DESC');

    const page = filters.page || 1;
    const limit = filters.limit || 20;
    query.skip((page - 1) * limit).take(limit);

    const [listings, total] = await query.getManyAndCount();

    return { listings, total };
  }

  async getCategories(): Promise<Array<{ category: string; count: number }>> {
    const result = await this.listingRepo
      .createQueryBuilder('l')
      .select('l.category', 'category')
      .addSelect('COUNT(*)', 'count')
      .where('l.status = :status', { status: 'published' })
      .groupBy('l.category')
      .orderBy('count', 'DESC')
      .getRawMany();

    return result.map(r => ({ category: r.category, count: parseInt(r.count) }));
  }

  async getFeaturedListings(limit: number = 10): Promise<MarketplaceListing[]> {
    return this.listingRepo.find({
      where: { status: 'published' },
      order: { rating: 'DESC', installCount: 'DESC' },
      take: limit,
    });
  }

  async getPopularListings(limit: number = 10): Promise<MarketplaceListing[]> {
    return this.listingRepo.find({
      where: { status: 'published' },
      order: { installCount: 'DESC', rating: 'DESC' },
      take: limit,
    });
  }

  async getNewListings(limit: number = 10): Promise<MarketplaceListing[]> {
    return this.listingRepo.find({
      where: { status: 'published' },
      order: { publishedAt: 'DESC' },
      take: limit,
    });
  }

  async installConnector(tenantId: string, listingId: string, userId?: string): Promise<void> {
    const listing = await this.listingRepo.findOne({ where: { listingId } });
    if (!listing) throw new Error(`Listing ${listingId} not found`);

    listing.installCount++;
    await this.listingRepo.save(listing);

    await this.eventEmitter.emitAsync('marketplace.connector.installed', {
      listingId,
      connectorId: listing.connectorId,
      tenantId,
      userId,
      timestamp: new Date(),
    });
  }

  async createReview(review: Partial<ConnectorReview>): Promise<ConnectorReview> {
    const existing = await this.reviewRepo.findOne({
      where: { connectorId: review.connectorId, tenantId: review.tenantId },
    });

    if (existing) {
      Object.assign(existing, review);
      return this.reviewRepo.save(existing);
    }

    const entity = this.reviewRepo.create({
      ...review,
      reviewId: require('crypto').randomUUID(),
    });

    const saved = await this.reviewRepo.save(entity);

    await this.updateConnectorRating(review.connectorId!);

    await this.eventEmitter.emitAsync('marketplace.review.created', {
      reviewId: saved.reviewId,
      connectorId: saved.connectorId,
      tenantId: saved.tenantId,
      rating: saved.rating,
      timestamp: new Date(),
    });

    return saved;
  }

  async getReviews(connectorId: string, filters: { tenantId?: string; rating?: number } = {}): Promise<ConnectorReview[]> {
    const query = this.reviewRepo.createQueryBuilder('r')
      .where('r.connectorId = :connectorId', { connectorId });

    if (filters.tenantId) query.andWhere('r.tenantId = :tenantId', { tenantId: filters.tenantId });
    if (filters.rating) query.andWhere('r.rating = :rating', { rating: filters.rating });

    return query.orderBy('r.createdAt', 'DESC').limit(50).getMany();
  }

  async getReviewSummary(connectorId: string): Promise<any> {
    const reviews = await this.reviewRepo.find({ where: { connectorId } });

    if (reviews.length === 0) {
      return { averageRating: 0, totalReviews: 0, ratingDistribution: {}, verifiedCount: 0 };
    }

    const distribution = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
    for (const review of reviews) {
      distribution[Math.round(review.rating)]++;
    }

    return {
      averageRating: reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length,
      totalReviews: reviews.length,
      ratingDistribution: distribution,
      verifiedCount: reviews.filter(r => r.isVerified).length,
      recentReviews: reviews.slice(0, 5),
    };
  }

  async markReviewHelpful(reviewId: string): Promise<void> {
    await this.reviewRepo.increment({ reviewId }, 'helpfulCount', 1);
  }

  async reportReview(reviewId: string, reason: string): Promise<void> {
    await this.eventEmitter.emitAsync('marketplace.review.reported', { reviewId, reason, timestamp: new Date() });
  }

  async createTemplate(template: Partial<IntegrationTemplate>): Promise<IntegrationTemplate> {
    const entity = this.templateRepo.create({
      ...template,
      templateId: require('crypto').randomUUID(),
    });

    return this.templateRepo.save(entity);
  }

  async getTemplate(templateId: string): Promise<IntegrationTemplate | null> {
    return this.templateRepo.findOne({ where: { templateId } });
  }

  async getTemplates(filters: { category?: string; connectorIds?: string[] } = {}): Promise<IntegrationTemplate[]> {
    const query = this.templateRepo.createQueryBuilder('t')
      .where('t.isActive = true');

    if (filters.category) query.andWhere('t.category = :category', { category: filters.category });
    if (filters.connectorIds?.length) query.andWhere('t.connectorIds && :connectorIds', { connectorIds: filters.connectorIds });

    return query.orderBy('t.usageCount', 'DESC').getMany();
  }

  async useTemplate(templateId: string, tenantId: string): Promise<void> {
    await this.templateRepo.increment({ templateId }, 'usageCount', 1);

    await this.eventEmitter.emitAsync('marketplace.template.used', {
      templateId,
      tenantId,
      timestamp: new Date(),
    });
  }

  async getMarketplaceStats(): Promise<MarketplaceStats> {
    const listings = await this.listingRepo.find({ where: { status: 'published' } });
    const reviews = await this.reviewRepo.find();

    const byCategory: Record<string, number> = {};
    const byPricing: Record<string, number> = {};

    for (const listing of listings) {
      byCategory[listing.category] = (byCategory[listing.category] || 0) + 1;
      const pricingType = listing.pricing?.type || 'unknown';
      byPricing[pricingType] = (byPricing[pricingType] || 0) + 1;
    }

    const topCategories = Object.entries(byCategory)
      .map(([category, count]) => ({ category, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 10);

    return {
      totalListings: listings.length,
      byCategory,
      byPricing,
      totalInstalls: listings.reduce((sum, l) => sum + l.installCount, 0),
      averageRating: reviews.length > 0 ? reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length : 0,
      topCategories,
      recentActivity: [
        { type: 'new_listings', count: listings.filter(l => l.publishedAt && l.publishedAt > new Date(Date.now() - 86400000)).length, period: '24h' },
        { type: 'installs', count: 0, period: '24h' },
        { type: 'reviews', count: reviews.filter(r => r.createdAt > new Date(Date.now() - 86400000)).length, period: '24h' },
      ],
    };
  }

  async getPublisherStats(publisherId: string): Promise<any> {
    const listings = await this.listingRepo.find({ where: { publisherId } });

    return {
      totalListings: listings.length,
      publishedListings: listings.filter(l => l.status === 'published').length,
      totalInstalls: listings.reduce((sum, l) => sum + l.installCount, 0),
      totalViews: listings.reduce((sum, l) => sum + l.viewCount, 0),
      averageRating: listings.length > 0 ? listings.reduce((sum, l) => sum + l.rating, 0) / listings.length : 0,
      listings: listings.map(l => ({
        listingId: l.listingId,
        title: l.title,
        status: l.status,
        installs: l.installCount,
        views: l.viewCount,
        rating: l.rating,
      })),
    };
  }

  async searchListings(query: string, filters: ListingFilters = {}): Promise<MarketplaceListing[]> {
    return this.listingRepo
      .createQueryBuilder('l')
      .where('l.status = :status', { status: 'published' })
      .andWhere('(l.title ILIKE :query OR l.description ILIKE :query OR l.tags @> :tags)', {
        query: `%${query}%`,
        tags: JSON.stringify([query]),
      })
      .orderBy('l.installCount', 'DESC')
      .addOrderBy('l.rating', 'DESC')
      .limit(filters.limit || 20)
      .getMany();
  }

  async getRecommendations(tenantId: string, installedConnectorIds: string[] = [], limit: number = 10): Promise<MarketplaceListing[]> {
    const installedCategories = await this.getConnectorCategories(installedConnectorIds);

    return this.listingRepo
      .createQueryBuilder('l')
      .where('l.status = :status', { status: 'published' })
      .andWhere('l.connectorId NOT IN (:...installed)', { installed: installedConnectorIds.length > 0 ? installedConnectorIds : [''] })
      .andWhere('l.category IN (:...categories)', { categories: installedCategories.length > 0 ? installedCategories : ['erp', 'crm', 'ecommerce'] })
      .orderBy('l.rating', 'DESC')
      .addOrderBy('l.installCount', 'DESC')
      .limit(limit)
      .getMany();
  }

  private async getConnectorCategories(connectorIds: string[]): Promise<string[]> {
    if (connectorIds.length === 0) return [];

    const connectors = await this.connectorRepo.find({ where: { connectorId: In(connectorIds) } });
    return [...new Set(connectors.map(c => c.category))];
  }

  private async updateConnectorRating(connectorId: string): Promise<void> {
    const reviews = await this.reviewRepo.find({ where: { connectorId } });
    if (reviews.length === 0) return;

    const avgRating = reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length;

    await this.connectorRepo.update(connectorId, {
      rating: Math.round(avgRating * 10) / 10,
      reviewCount: reviews.length,
    });
  }

  @Cron(CronExpression.EVERY_DAY_AT_MIDNIGHT)
  async updateListingMetrics(): Promise<void> {
    this.logger.debug('Updating marketplace metrics');
  }
}