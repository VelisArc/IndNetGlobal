import {
  Controller,
  Get,
  Post,
  Body,
  Param,
  Query,
  UseGuards,
  ParseUUIDPipe,
  Req,
  Delete,
  Patch,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { OrgScopeGuard } from '../guards/org-scope.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { Public } from '../auth/decorators/public.decorator';
import { Role } from '../auth/dto/login.dto';
import { ReviewsService } from './reviews.service';
import {
  requireNumber,
  requireString,
  requireUuid,
  requireFields,
  parsePagination,
  requireEnum,
} from '../utils/validation.util';

@Controller('api/v1/reviews')
export class ReviewsController {
  constructor(private readonly reviewsService: ReviewsService) {}

  private getOrgId(req: any): string {
    return req.user.organization_id;
  }
  private getActorId(req: any): string | undefined {
    return req.user.id;
  }
  private getCustomerId(req: any): string {
    return req.user.customer_id || req.user.id;
  }

  // ============ Public ============

  @Public()
  @Get('products/:productId')
  async listPublicReviews(
    @Param('productId') productId: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    const pagination = parsePagination({ page, limit }, { defaultLimit: 20, maxLimit: 100 });
    return this.reviewsService.listProductReviews(productId, 'approved', pagination.page, pagination.limit);
  }

  @Public()
  @Get('products/:productId/rating-summary')
  async getRatingSummary(@Param('productId') productId: string) {
    return this.reviewsService.getProductRatingSummary(productId);
  }

  // ============ Private ============

  @UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
  @Post('products/:productId')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER, Role.OWNER, Role.WORKSPACE_OWNER, Role.VIEWER)
  async createReview(
    @Param('productId') productId: string,
    @Req() req: any,
    @Body() body: { rating: number; title: string; body: string; customer_name?: string; verified_purchase?: boolean; purchase_proof?: Record<string, any> },
  ) {
    requireFields(body, ['rating', 'title', 'body']);
    const rating = requireNumber(body.rating, 'rating', { required: true, min: 1, max: 5 });
    const title = requireString(body.title, 'title', { min: 1, max: 200 });
    const reviewBody = requireString(body.body, 'body', { min: 1, max: 4000 });
    const customerName = body.customer_name ? requireString(body.customer_name, 'customer_name', { max: 200 }) : undefined;
    return this.reviewsService.createReview({
      organization_id: this.getOrgId(req),
      productId,
      customerId: this.getCustomerId(req),
      customerName,
      rating,
      title,
      body: reviewBody,
      verifiedPurchase: Boolean(body.verified_purchase),
      purchaseProof: body.purchase_proof || {},
      createdBy: this.getActorId(req),
    });
  }

  @UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
  @Get('products/:productId/mine')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER, Role.OWNER, Role.WORKSPACE_OWNER, Role.VIEWER)
  async myReviews(
    @Param('productId') productId: string,
    @Req() req: any,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    const pagination = parsePagination({ page, limit }, { defaultLimit: 20, maxLimit: 100 });
    return this.reviewsService.listProductReviews(
      productId,
      'all',
      pagination.page,
      pagination.limit,
      this.getOrgId(req),
      this.getCustomerId(req),
    );
  }

  @UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
  @Post(':reviewId/vote')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER, Role.OWNER, Role.WORKSPACE_OWNER, Role.VIEWER)
  async voteReview(
    @Param('reviewId', ParseUUIDPipe) reviewId: string,
    @Req() req: any,
    @Body() body: { vote_type: 'helpful' | 'not_helpful' },
  ) {
    requireFields(body, ['vote_type']);
    const voteType = requireEnum(body.vote_type, 'vote_type', ['helpful', 'not_helpful']);
    return this.reviewsService.voteReview({
      organization_id: this.getOrgId(req),
      reviewId,
      customerId: this.getCustomerId(req),
      voteType,
    });
  }

  @UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
  @Patch(':reviewId/owner-response')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER, Role.OWNER, Role.WORKSPACE_OWNER)
  async ownerRespond(
    @Param('reviewId', ParseUUIDPipe) reviewId: string,
    @Req() req: any,
    @Body() body: { response: string },
  ) {
    requireFields(body, ['response']);
    const response = requireString(body.response, 'response', { min: 1, max: 2000 });
    return this.reviewsService.ownerRespond({
      organization_id: this.getOrgId(req),
      reviewId,
      response,
      respondedBy: this.getActorId(req),
    });
  }

  @UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
  @Delete(':reviewId')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER, Role.OWNER, Role.WORKSPACE_OWNER)
  async deleteReview(@Param('reviewId', ParseUUIDPipe) reviewId: string, @Req() req: any) {
    return this.reviewsService.deleteReview(this.getOrgId(req), reviewId, this.getActorId(req));
  }

  // ============ Moderation ============

  @UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
  @Get('moderation')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER, Role.OWNER, Role.WORKSPACE_OWNER)
  async listForModeration(
    @Req() req: any,
    @Query('status') status?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    const pagination = parsePagination({ page, limit }, { defaultLimit: 20, maxLimit: 100 });
    return this.reviewsService.listReviewsForModeration(this.getOrgId(req), status, pagination.page, pagination.limit);
  }

  @UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
  @Patch(':reviewId/moderate')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER, Role.OWNER, Role.WORKSPACE_OWNER)
  async moderateReview(
    @Param('reviewId', ParseUUIDPipe) reviewId: string,
    @Req() req: any,
    @Body() body: { status: 'approved' | 'rejected' | 'hidden'; reason?: string },
  ) {
    requireFields(body, ['status']);
    const status = requireEnum(body.status, 'status', ['approved', 'rejected', 'hidden']);
    return this.reviewsService.moderateReview({
      organization_id: this.getOrgId(req),
      reviewId,
      status,
      reason: body.reason ? requireString(body.reason, 'reason', { max: 500 }) : undefined,
      moderatedBy: this.getActorId(req),
    });
  }
}
