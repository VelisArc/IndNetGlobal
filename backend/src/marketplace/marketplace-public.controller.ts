import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
  Query,
  HttpCode,
  HttpStatus,
  UseGuards,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth } from '@nestjs/swagger';
import { MarketplacePublicService } from './services/marketplace-public.service';
import { ReviewEntity, ReviewType, ReviewStatus } from './entities/review.entity';
import { FeaturedListingEntity, FeaturedListingType, FeaturedListingStatus } from './entities/featured-listing.entity';
import { VerificationRequestEntity, VerificationType, VerificationStatus, VerificationLevel } from './entities/verification-request.entity'
import { MarketplaceSearchEntity, SearchType } from './entities/marketplace-search.entity'
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { OrgScopeGuard } from '../guards/org-scope.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { User } from '../iam/entities/user.entity';

@ApiTags('marketplace-public')
@ApiBearerAuth()
@Controller('api/v1/public/marketplace')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class MarketplacePublicController {
  constructor(private readonly marketplaceService: MarketplacePublicService) {}

  // ============================================================
  // Product Discovery
  // ============================================================

  @Get('products/search')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'procurement_manager', 'viewer')
  @ApiOperation({ summary: 'Search products in public marketplace' })
  @ApiResponse({ status: 200, description: 'Paginated product search results' })
  async searchProducts(
    @CurrentUser() user: User,
    @Query('query') query?: string,
    @Query('category_id') category_id?: string,
    @Query('brand_id') brand_id?: string,
    @Query('supplier_id') supplier_id?: string,
    @Query('price_min') price_min?: number,
    @Query('price_max') price_max?: number,
    @Query('location') location?: string,
    @Query('radius_km') radius_km?: number,
    @Query('filters') filters?: string,
    @Query('sort_by') sort_by?: 'relevance' | 'price_asc' | 'price_desc' | 'newest' | 'rating',
    @Query('page') page = 1,
    @Query('limit') limit = 20,
  ) {
    return this.marketplaceService.searchProducts({
      query,
      category_id,
      brand_id,
      supplier_id,
      price_min,
      price_max,
      location,
      radius_km,
      filters: filters ? JSON.parse(filters) : undefined,
      sort_by,
      page: Number(page),
      limit: Number(limit),
    });
  }

  @Get('products/:id')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'procurement_manager', 'viewer')
  @ApiOperation({ summary: 'Get product details' })
  @ApiResponse({ status: 200, description: 'Product details' })
  async getProduct(
    @CurrentUser() user: User,
    @Param('id') id: string,
  ) {
    return this.marketplaceService.getProduct(id);
  }

  @Get('products/:id/recommendations')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'procurement_manager', 'viewer')
  @ApiOperation({ summary: 'Get product recommendations' })
  @ApiResponse({ status: 200, description: 'Recommended products' })
  async getProductRecommendations(
    @CurrentUser() user: User,
    @Param('id') id: string,
    @Query('limit') limit = 10,
  ) {
    return this.marketplaceService.getProductRecommendations(id, Number(limit));
  }

  @Get('products/trending')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'procurement_manager', 'viewer')
  @ApiOperation({ summary: 'Get trending products' })
  @ApiResponse({ status: 200, description: 'Trending products' })
  async getTrendingProducts(
    @CurrentUser() user: User,
    @Query('category_id') category_id?: string,
    @Query('limit') limit = 20,
  ) {
    return this.marketplaceService.getTrendingProducts(category_id, Number(limit));
  }

  // ============================================================
  // Supplier Discovery
  // ============================================================

  @Get('suppliers/search')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'procurement_manager', 'viewer')
  @ApiOperation({ summary: 'Search suppliers in public marketplace' })
  @ApiResponse({ status: 200, description: 'Paginated supplier search results' })
  async searchSuppliers(
    @CurrentUser() user: User,
    @Query('query') query?: string,
    @Query('category_id') category_id?: string,
    @Query('location') location?: string,
    @Query('radius_km') radius_km?: number,
    @Query('verification_level') verification_level?: string,
    @Query('min_rating') min_rating?: number,
    @Query('capabilities') capabilities?: string,
    @Query('certifications') certifications?: string,
    @Query('sort_by') sort_by?: 'relevance' | 'rating' | 'verified' | 'response_rate',
    @Query('page') page = 1,
    @Query('limit') limit = 20,
  ) {
    return this.marketplaceService.searchSuppliers({
      query,
      category_id,
      location,
      radius_km,
      verification_level,
      min_rating,
      capabilities: capabilities ? capabilities.split(',') : undefined,
      certifications: certifications ? certifications.split(',') : undefined,
      sort_by,
      page: Number(page),
      limit: Number(limit),
    });
  }

  @Get('suppliers/:id')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'procurement_manager', 'viewer')
  @ApiOperation({ summary: 'Get supplier details' })
  @ApiResponse({ status: 200, description: 'Supplier details' })
  async getSupplier(
    @CurrentUser() user: User,
    @Param('id') id: string,
  ) {
    return this.marketplaceService.getSupplier(id);
  }

  @Get('suppliers/:id/products')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'procurement_manager', 'viewer')
  @ApiOperation({ summary: 'Get supplier products' })
  @ApiResponse({ status: 200, description: 'Supplier products' })
  async getSupplierProducts(
    @CurrentUser() user: User,
    @Param('id') supplierId: string,
    @Query('page') page = 1,
    @Query('limit') limit = 20,
  ) {
    return this.marketplaceService.getSupplierProducts(supplierId, Number(page), Number(limit));
  }

  @Get('suppliers/:id/reviews')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'procurement_manager', 'viewer')
  @ApiOperation({ summary: 'Get supplier reviews' })
  @ApiResponse({ status: 200, description: 'Supplier reviews' })
  async getSupplierReviews(
    @CurrentUser() user: User,
    @Param('id') supplierId: string,
    @Query('page') page = 1,
    @Query('limit') limit = 20,
  ) {
    return this.marketplaceService.getSupplierReviews(supplierId, Number(page), Number(limit));
  }

  // ============================================================
  // RFQ Marketplace
  // ============================================================

  @Post('rfqs')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'procurement_manager')
  @ApiOperation({ summary: 'Create RFQ in marketplace' })
  @ApiResponse({ status: 201, description: 'Created RFQ' })
  async createRfq(
    @CurrentUser() user: User,
    @Body() dto: {
      title: string;
      description: string;
      category_id?: string;
      budget_min?: number;
      budget_max?: number;
      deadline?: Date;
      required_delivery_date?: Date;
      specifications?: Record<string, any>;
      target_suppliers?: string[];
      is_public?: boolean;
    },
  ) {
    return this.marketplaceService.createRfq({
      organization_id: user.organization_id,
      user_id: user.id,
      ...dto,
    });
  }

  @Get('rfqs')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'procurement_manager', 'viewer')
  @ApiOperation({ summary: 'Search RFQs' })
  @ApiResponse({ status: 200, description: 'Paginated RFQ results' })
  async searchRfqs(
    @CurrentUser() user: User,
    @Query('status') status?: string,
    @Query('category_id') category_id?: string,
    @Query('deadline_from') deadline_from?: string,
    @Query('deadline_to') deadline_to?: string,
    @Query('page') page = 1,
    @Query('limit') limit = 20,
  ) {
    return this.marketplaceService.searchRfqs({
      organization_id: user.organization_id,
      status,
      category_id,
      deadline_from: deadline_from ? new Date(deadline_from) : undefined,
      deadline_to: deadline_to ? new Date(deadline_to) : undefined,
      page: Number(page),
      limit: Number(limit),
    });
  }

  @Get('rfqs/:id')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'procurement_manager', 'viewer')
  @ApiOperation({ summary: 'Get RFQ details' })
  @ApiResponse({ status: 200, description: 'RFQ details' })
  async getRfq(
    @CurrentUser() user: User,
    @Param('id') id: string,
  ) {
    return this.marketplaceService.getRfq(id);
  }

  @Post('rfqs/:id/quotes')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'procurement_manager')
  @ApiOperation({ summary: 'Submit quote for RFQ' })
  @ApiResponse({ status: 201, description: 'Submitted quote' })
  async submitQuote(
    @CurrentUser() user: User,
    @Param('id') rfqId: string,
    @Body() dto: {
      supplier_id: string;
      total_amount: number;
      currency: string;
      valid_until: Date;
      line_items: any[];
      notes?: string;
      terms_conditions?: string;
    },
  ) {
    return this.marketplaceService.submitQuote(rfqId, dto);
  }

  // ============================================================
  // Verification
  // ============================================================

  @Post('verification')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin')
  @ApiOperation({ summary: 'Request verification' })
  @ApiResponse({ status: 201, type: VerificationRequestEntity })
  async requestVerification(
    @CurrentUser() user: User,
    @Body() dto: {
      supplier_id?: string;
      company_profile_id?: string;
      verification_type: VerificationType;
      level?: VerificationLevel;
      documents: Record<string, any>;
      metadata?: Record<string, any>;
    },
  ) {
    return this.marketplaceService.requestVerification({
      organization_id: user.organization_id,
      ...dto,
    });
  }

  @Get('verification/:id')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'procurement_manager', 'viewer')
  @ApiOperation({ summary: 'Get verification request' })
  @ApiResponse({ status: 200, type: VerificationRequestEntity })
  async getVerification(
    @CurrentUser() user: User,
    @Param('id') id: string,
  ) {
    return this.marketplaceService.getVerificationRequest(id);
  }

  @Put('verification/:id/review')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin')
  @ApiOperation({ summary: 'Review verification request' })
  @ApiResponse({ status: 200, type: VerificationRequestEntity })
  async reviewVerification(
    @CurrentUser() user: User,
    @Param('id') id: string,
    @Body() dto: {
      status: VerificationStatus;
      notes?: string;
      rejection_reason?: string;
      expires_at?: Date;
    },
  ) {
    return this.marketplaceService.reviewVerification(id, {
      ...dto,
      reviewer_id: user.id,
    });
  }

  // ============================================================
  // Reviews
  // ============================================================

  @Post('reviews')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'procurement_manager')
  @ApiOperation({ summary: 'Create review' })
  @ApiResponse({ status: 201, type: ReviewEntity })
  async createReview(
    @CurrentUser() user: User,
    @Body() dto: {
      review_type: ReviewType;
      target_id: string;
      supplier_id?: string;
      product_id?: string;
      rating: number;
      title?: string;
      content?: string;
      criteria_ratings?: Record<string, number>;
      is_verified_purchase?: boolean;
    },
  ) {
    return this.marketplaceService.createReview({
      organization_id: user.organization_id,
      user_id: user.id,
      ...dto,
    });
  }

  @Get('reviews')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'procurement_manager', 'viewer')
  @ApiOperation({ summary: 'Search reviews' })
  @ApiResponse({ status: 200, description: 'Paginated review results' })
  async searchReviews(
    @CurrentUser() user: User,
    @Query('review_type') review_type?: ReviewType,
    @Query('target_id') target_id?: string,
    @Query('supplier_id') supplier_id?: string,
    @Query('product_id') product_id?: string,
    @Query('status') status?: ReviewStatus,
    @Query('page') page = 1,
    @Query('limit') limit = 20,
  ) {
    return this.marketplaceService.getReviews({
      review_type,
      target_id,
      supplier_id,
      product_id,
      status,
      page: Number(page),
      limit: Number(limit),
    });
  }

  // ============================================================
  // Featured Listings
  // ============================================================

  @Post('featured-listings')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin')
  @ApiOperation({ summary: 'Create featured listing' })
  @ApiResponse({ status: 201, type: FeaturedListingEntity })
  async createFeaturedListing(
    @CurrentUser() user: User,
    @Body() dto: {
      listing_type: FeaturedListingType;
      product_id?: string;
      supplier_id?: string;
      category_id?: string;
      title: string;
      subtitle?: string;
      description?: string;
      image_url?: string;
      link_url?: string;
      priority?: number;
      starts_at?: Date;
      ends_at?: Date;
      targeting?: Record<string, any>;
    },
  ) {
    return this.marketplaceService.createFeaturedListing({
      organization_id: user.organization_id,
      ...dto,
    });
  }

  @Get('featured-listings')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'procurement_manager', 'viewer')
  @ApiOperation({ summary: 'Get active featured listings' })
  @ApiResponse({ status: 200, description: 'Active featured listings' })
  async getFeaturedListings(
    @CurrentUser() user: User,
    @Query('listing_type') listing_type?: FeaturedListingType,
    @Query('category_id') category_id?: string,
    @Query('location') location?: string,
    @Query('limit') limit = 20,
  ) {
    return this.marketplaceService.getActiveFeaturedListings({
      listing_type,
      category_id,
      location,
      limit: Number(limit),
    });
  }

  // ============================================================
  // Analytics
  // ============================================================

  @Get('analytics/marketplace')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'procurement_manager', 'viewer')
  @ApiOperation({ summary: 'Get marketplace statistics' })
  @ApiResponse({ status: 200, description: 'Marketplace statistics' })
  async getMarketplaceStats(
    @CurrentUser() user: User,
  ) {
    return this.marketplaceService.getMarketplaceStats();
  }

  @Get('analytics/supplier/:supplierId')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'procurement_manager', 'viewer')
  @ApiOperation({ summary: 'Get supplier analytics' })
  @ApiResponse({ status: 200, description: 'Supplier analytics' })
  async getSupplierAnalytics(
    @CurrentUser() user: User,
    @Param('supplierId') supplierId: string,
  ) {
    return this.marketplaceService.getSupplierAnalytics(supplierId);
  }

  @Get('analytics/product/:productId')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'procurement_manager', 'viewer')
  @ApiOperation({ summary: 'Get product analytics' })
  @ApiResponse({ status: 200, description: 'Product analytics' })
  async getProductAnalytics(
    @CurrentUser() user: User,
    @Param('productId') productId: string,
  ) {
    return this.marketplaceService.getProductAnalytics(productId);
  }

  @Get('analytics/search')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'procurement_manager', 'viewer')
  @ApiOperation({ summary: 'Get search analytics' })
  @ApiResponse({ status: 200, description: 'Search analytics' })
  async getSearchAnalytics(
    @CurrentUser() user: User,
    @Query('date_from') date_from?: string,
    @Query('date_to') date_to?: string,
    @Query('category_id') category_id?: string,
  ) {
    return this.marketplaceService.getSearchAnalytics({
      date_from: date_from ? new Date(date_from) : undefined,
      date_to: date_to ? new Date(date_to) : undefined,
      category_id,
    });
  }
}
