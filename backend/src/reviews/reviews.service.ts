import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ConflictException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource } from 'typeorm';
import { ProductReview } from './entities/product-review.entity';
import { ProductReviewVote } from './entities/product-review-vote.entity';
import { AuditService } from '../audit/audit.service';
import { NotificationService } from '../notifications/services/notification.service';

export interface CreateReviewInput {
  organization_id: string;
  productId: string;
  customerId: string;
  customerName?: string;
  rating: number;
  title: string;
  body: string;
  verifiedPurchase?: boolean;
  purchaseProof?: Record<string, any>;
  createdBy?: string;
}

export interface VoteReviewInput {
  organization_id: string;
  reviewId: string;
  customerId: string;
  voteType: 'helpful' | 'not_helpful';
}

export interface ModerateReviewInput {
  organization_id: string;
  reviewId: string;
  status: 'approved' | 'rejected' | 'hidden';
  reason?: string;
  moderatedBy?: string;
}

export interface OwnerReviewResponseInput {
  organization_id: string;
  reviewId: string;
  response: string;
  respondedBy: string;
}

@Injectable()
export class ReviewsService {
  constructor(
    @InjectRepository(ProductReview)
    private readonly reviewRepo: Repository<ProductReview>,
    @InjectRepository(ProductReviewVote)
    private readonly voteRepo: Repository<ProductReviewVote>,
    private readonly dataSource: DataSource,
    private readonly auditService: AuditService,
    private readonly notificationService: NotificationService,
  ) {}

  private async audit(
    organizationId: string,
    actorId: string | undefined,
    action: string,
    resourceType: string,
    resourceId: string,
    metadata?: Record<string, any>,
  ): Promise<void> {
    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: actorId,
      action,
      resource_type: resourceType,
      resource_id: resourceId,
      metadata: metadata || null,
    });
  }

  async createReview(input: CreateReviewInput): Promise<ProductReview> {
    if (input.rating < 1 || input.rating > 5) {
      throw new BadRequestException('Rating must be between 1 and 5');
    }
    const existing = await this.reviewRepo.findOne({
      where: {
        organization_id: input.organization_id,
        product_id: input.productId,
        customer_id: input.customerId,
        deleted_at: null,
      },
    });
    if (existing) {
      throw new ConflictException('You have already reviewed this product');
    }
    const review = this.reviewRepo.create({
      organization_id: input.organization_id,
      product_id: input.productId,
      customer_id: input.customerId,
      customer_name: input.customerName || null,
      rating: input.rating,
      title: input.title,
      body: input.body,
      status: 'pending',
      verified_purchase: Boolean(input.verifiedPurchase),
      purchase_proof: input.purchaseProof || {},
      created_by: input.createdBy || null,
    });
    const saved = await this.reviewRepo.save(review);

    await this.auditService.log({
      organization_id: input.organization_id,
      actor_user_id: input.createdBy,
      action: 'review.created',
      resource_type: 'product_review',
      resource_id: saved.id,
      metadata: { product_id: input.productId, rating: input.rating },
    });

    return saved;
  }

  async listProductReviews(
    productId: string,
    status: 'approved' | 'pending' | 'rejected' | 'hidden' | 'all' = 'approved',
    page = 1,
    limit = 20,
    organizationId?: string,
    customerId?: string,
  ): Promise<{
    reviews: ProductReview[];
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  }> {
    const where: any = { product_id: productId, deleted_at: null };
    if (status !== 'all') where.status = status;
    if (organizationId) where.organization_id = organizationId;
    if (customerId) where.customer_id = customerId;

    const [items, total] = await this.reviewRepo.findAndCount({
      where,
      order: { created_at: 'DESC' },
      skip: (page - 1) * limit,
      take: limit,
    });
    return {
      reviews: items,
      total,
      page,
      limit,
      totalPages: Math.max(Math.ceil(total / limit), 1),
    };
  }

  async getProductRatingSummary(
    productId: string,
    organizationId?: string,
  ): Promise<{
    averageRating: number;
    totalReviews: number;
    ratingDistribution: Record<number, number>;
  }> {
    const where: any = { product_id: productId, status: 'approved', deleted_at: null };
    if (organizationId) where.organization_id = organizationId;

    const reviews = await this.reviewRepo.find({ where });
    const total = reviews.length;
    const averageRating =
      total > 0 ? Math.round((reviews.reduce((s, r) => s + r.rating, 0) / total) * 10) / 10 : 0;
    const ratingDistribution: Record<number, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
    for (const r of reviews) {
      ratingDistribution[r.rating] = (ratingDistribution[r.rating] || 0) + 1;
    }
    return { averageRating, totalReviews: total, ratingDistribution };
  }

  async voteReview(input: VoteReviewInput): Promise<ProductReviewVote> {
    const review = await this.reviewRepo.findOne({
      where: { id: input.reviewId, organization_id: input.organization_id },
    });
    if (!review) throw new NotFoundException('Review not found');

    const existing = await this.voteRepo.findOne({
      where: {
        organization_id: input.organization_id,
        product_review_id: input.reviewId,
        customer_id: input.customerId,
      },
    });
    if (existing) {
      // Toggle: same vote removes, different vote updates.
      if (existing.vote_type === input.voteType) {
        await this.voteRepo.remove(existing);
        if (input.voteType === 'helpful') {
          review.helpful_votes = Math.max(0, review.helpful_votes - 1);
        } else {
          review.not_helpful_votes = Math.max(0, review.not_helpful_votes - 1);
        }
        await this.reviewRepo.save(review);
        return existing;
      }
      existing.vote_type = input.voteType;
      const savedVote = await this.voteRepo.save(existing);
      if (input.voteType === 'helpful') {
        review.helpful_votes = Math.max(0, review.helpful_votes - 1) + 1;
        review.not_helpful_votes = Math.max(0, review.not_helpful_votes - 1);
      } else {
        review.not_helpful_votes = Math.max(0, review.not_helpful_votes - 1) + 1;
        review.helpful_votes = Math.max(0, review.helpful_votes - 1);
      }
      await this.reviewRepo.save(review);
      return savedVote;
    }

    const vote = this.voteRepo.create({
      organization_id: input.organization_id,
      product_review_id: input.reviewId,
      customer_id: input.customerId,
      vote_type: input.voteType,
    });
    const savedVote = await this.voteRepo.save(vote);
    if (input.voteType === 'helpful') {
      review.helpful_votes = (review.helpful_votes || 0) + 1;
    } else {
      review.not_helpful_votes = (review.not_helpful_votes || 0) + 1;
    }
    await this.reviewRepo.save(review);
    return savedVote;
  }

  async moderateReview(input: ModerateReviewInput): Promise<ProductReview> {
    const review = await this.reviewRepo.findOne({
      where: { id: input.reviewId, organization_id: input.organization_id },
    });
    if (!review) throw new NotFoundException('Review not found');
    review.status = input.status;
    review.moderation = {
      ...review.moderation,
      status: input.status,
      reason: input.reason || null,
      moderated_at: new Date().toISOString(),
      moderated_by: input.moderatedBy || null,
    };
    const saved = await this.reviewRepo.save(review);
    await this.auditService.log({
      organization_id: input.organization_id,
      actor_user_id: input.moderatedBy,
      action: 'review.moderated',
      resource_type: 'product_review',
      resource_id: review.id,
      metadata: { status: input.status, reason: input.reason },
    });
    return saved;
  }

  async ownerRespond(input: OwnerReviewResponseInput): Promise<ProductReview> {
    const review = await this.reviewRepo.findOne({
      where: { id: input.reviewId, organization_id: input.organization_id },
    });
    if (!review) throw new NotFoundException('Review not found');
    if (review.status !== 'approved') {
      throw new BadRequestException('Can only respond to approved reviews');
    }
    review.owner_response = input.response;
    review.owner_response_by = input.respondedBy;
    review.owner_response_at = new Date();
    const saved = await this.reviewRepo.save(review);
    await this.auditService.log({
      organization_id: input.organization_id,
      actor_user_id: input.respondedBy,
      action: 'review.owner_response',
      resource_type: 'product_review',
      resource_id: review.id,
    });
    return saved;
  }

  async deleteReview(
    organizationId: string,
    reviewId: string,
    actorId?: string,
  ): Promise<void> {
    const review = await this.reviewRepo.findOne({
      where: { id: reviewId, organization_id: organizationId },
    });
    if (!review) throw new NotFoundException('Review not found');
    review.deleted_at = new Date();
    await this.reviewRepo.save(review);
    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: actorId,
      action: 'review.deleted',
      resource_type: 'product_review',
      resource_id: reviewId,
    });
  }

  async listReviewsForModeration(
    organizationId: string,
    status?: string,
    page = 1,
    limit = 20,
  ): Promise<{
    reviews: ProductReview[];
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  }> {
    const where: any = { organization_id: organizationId, deleted_at: null };
    if (status) where.status = status;
    const [items, total] = await this.reviewRepo.findAndCount({
      where,
      order: { created_at: 'DESC' },
      skip: (page - 1) * limit,
      take: limit,
    });
    return {
      reviews: items,
      total,
      page,
      limit,
      totalPages: Math.max(Math.ceil(total / limit), 1),
    };
  }
}
