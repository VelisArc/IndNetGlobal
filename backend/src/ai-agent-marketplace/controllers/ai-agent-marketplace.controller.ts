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
  Req,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../../auth/guards/roles.guard';
import { Roles } from '../../auth/decorators/roles.decorator';
import { CurrentUser } from '../../auth/decorators/current-user.decorator';
import { OrganizationContext } from '../../iam/decorators/organization-context.decorator';

import { AiAgentMarketplaceService } from '../services/ai-agent-marketplace.service';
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

@ApiTags('AI Agent Marketplace')
@Controller('ai-agent-marketplace')
@UseGuards(JwtAuthGuard, RolesGuard)
@ApiBearerAuth()
export class AiAgentMarketplaceController {
  constructor(private readonly marketplaceService: AiAgentMarketplaceService) {}

  // ==================== ITEM MANAGEMENT ====================

  @Post('items')
  @Roles('admin', 'manager', 'developer')
  @ApiOperation({ summary: 'Create a new marketplace item' })
  @ApiResponse({ status: 201, description: 'Item created successfully' })
  async createItem(
    @Body() createItemDto: CreateMarketplaceItemDto,
    @OrganizationContext() organizationId: string,
    @CurrentUser() user: any,
  ) {
    return this.marketplaceService.createItem(createItemDto, organizationId, user.id);
  }

  @Get('items')
  @Roles('admin', 'manager', 'developer', 'viewer')
  @ApiOperation({ summary: 'List marketplace items with filters' })
  @ApiResponse({ status: 200, description: 'Items retrieved successfully' })
  async getItems(
    @Query() query: MarketplaceItemQueryDto,
    @OrganizationContext() organizationId: string,
  ) {
    return this.marketplaceService.getItems(query, organizationId);
  }

  @Get('items/search')
  @Roles('admin', 'manager', 'developer', 'viewer')
  @ApiOperation({ summary: 'Search marketplace items' })
  @ApiQuery({ name: 'q', required: true, description: 'Search query' })
  @ApiQuery({ name: 'type', required: false, enum: ['agent_template', 'workflow_template', 'tool_plugin', 'prompt_template', 'knowledge_base', 'model_config', 'integration_connector'] })
  @ApiQuery({ name: 'category', required: false })
  @ApiQuery({ name: 'tags', required: false, isArray: true })
  @ApiQuery({ name: 'licenseType', required: false, enum: ['free', 'freemium', 'paid', 'subscription', 'enterprise', 'custom'] })
  @ApiQuery({ name: 'minPrice', required: false, type: Number })
  @ApiQuery({ name: 'maxPrice', required: false, type: Number })
  @ApiQuery({ name: 'minRating', required: false, type: Number })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  async searchItems(
    @Query('q') query: string,
    @Query('type') type?: string,
    @Query('category') category?: string,
    @Query('tags') tags?: string[],
    @Query('licenseType') licenseType?: string,
    @Query('minPrice') minPrice?: number,
    @Query('maxPrice') maxPrice?: number,
    @Query('minRating') minRating?: number,
    @Query('page') page = 1,
    @Query('limit') limit = 20,
    @OrganizationContext() organizationId?: string,
  ) {
    return this.marketplaceService.searchItems(query, {
      type: type as any,
      category,
      tags,
      licenseType: licenseType as any,
      minPrice,
      maxPrice,
      minRating,
    }, organizationId, page, limit);
  }

  @Get('items/featured')
  @Roles('admin', 'manager', 'developer', 'viewer')
  @ApiOperation({ summary: 'Get featured marketplace items' })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  async getFeaturedItems(
    @Query('limit') limit = 10,
  ) {
    return this.marketplaceService.getFeaturedItems(limit);
  }

  @Get('items/recommendations')
  @Roles('admin', 'manager', 'developer', 'viewer')
  @ApiOperation({ summary: 'Get personalized recommendations' })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  async getRecommendations(
    @Query('limit') limit = 10,
    @OrganizationContext() organizationId: string,
    @CurrentUser() user: any,
  ) {
    return this.marketplaceService.getRecommendations(organizationId, user.id, limit);
  }

  @Get('items/categories')
  @Roles('admin', 'manager', 'developer', 'viewer')
  @ApiOperation({ summary: 'Get all categories with counts' })
  async getCategories() {
    return this.marketplaceService.getCategories();
  }

  @Get('items/stats')
  @Roles('admin', 'manager')
  @ApiOperation({ summary: 'Get marketplace statistics' })
  async getStats(
    @OrganizationContext() organizationId?: string,
  ) {
    return this.marketplaceService.getMarketplaceStats(organizationId);
  }

  @Get('items/:id')
  @Roles('admin', 'manager', 'developer', 'viewer')
  @ApiOperation({ summary: 'Get marketplace item by ID' })
  @ApiResponse({ status: 200, description: 'Item retrieved successfully' })
  @ApiResponse({ status: 404, description: 'Item not found' })
  async getItem(
    @Param('id') id: string,
    @OrganizationContext() organizationId: string,
  ) {
    return this.marketplaceService.getItemWithRelations(id, organizationId);
  }

  @Put('items/:id')
  @Roles('admin', 'manager', 'developer')
  @ApiOperation({ summary: 'Update marketplace item' })
  @ApiResponse({ status: 200, description: 'Item updated successfully' })
  async updateItem(
    @Param('id') id: string,
    @Body() updateItemDto: UpdateMarketplaceItemDto,
    @OrganizationContext() organizationId: string,
    @CurrentUser() user: any,
  ) {
    return this.marketplaceService.updateItem(id, updateItemDto, organizationId, user.id);
  }

  @Delete('items/:id')
  @Roles('admin', 'manager', 'developer')
  @ApiOperation({ summary: 'Delete marketplace item' })
  @HttpCode(HttpStatus.NO_CONTENT)
  async deleteItem(
    @Param('id') id: string,
    @OrganizationContext() organizationId: string,
    @CurrentUser() user: any,
  ) {
    return this.marketplaceService.deleteItem(id, organizationId, user.id);
  }

  @Post('items/:id/submit-review')
  @Roles('admin', 'manager', 'developer')
  @ApiOperation({ summary: 'Submit item for review' })
  async submitForReview(
    @Param('id') id: string,
    @OrganizationContext() organizationId: string,
    @CurrentUser() user: any,
  ) {
    return this.marketplaceService.submitForReview(id, organizationId, user.id);
  }

  @Post('items/:id/moderate')
  @Roles('admin')
  @ApiOperation({ summary: 'Moderate item (approve/reject)' })
  async moderateItem(
    @Param('id') id: string,
    @Body() moderationAction: ModerationActionDto,
    @CurrentUser() user: any,
  ) {
    return this.marketplaceService.moderateItem(id, moderationAction, user.id);
  }

  @Post('items/bulk-moderate')
  @Roles('admin')
  @ApiOperation({ summary: 'Bulk moderate items' })
  async bulkModerate(
    @Body() bulkModeration: BulkModerationDto,
    @CurrentUser() user: any,
  ) {
    return this.marketplaceService.bulkModerate(bulkModeration, user.id);
  }

  @Post('items/:id/feature')
  @Roles('admin')
  @ApiOperation({ summary: 'Feature/unfeature item' })
  async featureItem(
    @Param('id') id: string,
    @Body() featureDto: FeatureItemDto,
    @CurrentUser() user: any,
  ) {
    return this.marketplaceService.featureItem(id, featureDto, user.id);
  }

  @Post('items/:id/verify')
  @Roles('admin')
  @ApiOperation({ summary: 'Verify/unverify item' })
  async verifyItem(
    @Param('id') id: string,
    @Body() verifyDto: VerifyItemDto,
    @CurrentUser() user: any,
  ) {
    return this.marketplaceService.verifyItem(id, verifyDto, user.id);
  }

  // ==================== VERSION MANAGEMENT ====================

  @Get('items/:id/versions')
  @Roles('admin', 'manager', 'developer', 'viewer')
  @ApiOperation({ summary: 'Get all versions of an item' })
  async getVersions(
    @Param('id') id: string,
  ) {
    return this.marketplaceService.getVersions(id);
  }

  @Get('items/:id/versions/:version')
  @Roles('admin', 'manager', 'developer', 'viewer')
  @ApiOperation({ summary: 'Get specific version of an item' })
  async getVersion(
    @Param('id') id: string,
    @Param('version') version: string,
  ) {
    return this.marketplaceService.getVersion(id, version);
  }

  // ==================== INSTALLATION MANAGEMENT ====================

  @Post('items/:id/install')
  @Roles('admin', 'manager', 'developer')
  @ApiOperation({ summary: 'Install marketplace item' })
  @ApiResponse({ status: 201, description: 'Item installed successfully' })
  async installItem(
    @Param('id') id: string,
    @Body() installDto: InstallItemDto,
    @OrganizationContext() organizationId: string,
    @CurrentUser() user: any,
  ) {
    return this.marketplaceService.installItem(id, installDto, organizationId, user.id);
  }

  @Delete('items/:id/uninstall')
  @Roles('admin', 'manager', 'developer')
  @ApiOperation({ summary: 'Uninstall marketplace item' })
  @HttpCode(HttpStatus.NO_CONTENT)
  async uninstallItem(
    @Param('id') id: string,
    @OrganizationContext() organizationId: string,
    @CurrentUser() user: any,
  ) {
    return this.marketplaceService.uninstallItem(id, organizationId, user.id);
  }

  @Get('installations')
  @Roles('admin', 'manager', 'developer', 'viewer')
  @ApiOperation({ summary: 'Get organization installations' })
  async getInstallations(
    @OrganizationContext() organizationId: string,
    @CurrentUser() user: any,
  ) {
    return this.marketplaceService.getInstallations(organizationId, user.id);
  }

  @Get('installations/:itemId')
  @Roles('admin', 'manager', 'developer', 'viewer')
  @ApiOperation({ summary: 'Get specific installation' })
  async getInstallation(
    @Param('itemId') itemId: string,
    @OrganizationContext() organizationId: string,
  ) {
    return this.marketplaceService.getInstallation(itemId, organizationId);
  }

  @Post('installations/:itemId/usage')
  @Roles('admin', 'manager', 'developer')
  @ApiOperation({ summary: 'Record installation usage' })
  @HttpCode(HttpStatus.NO_CONTENT)
  async recordUsage(
    @Param('itemId') itemId: string,
    @OrganizationContext() organizationId: string,
  ) {
    return this.marketplaceService.updateInstallationUsage(itemId, organizationId);
  }

  // ==================== REVIEW MANAGEMENT ====================

  @Post('items/:id/reviews')
  @Roles('admin', 'manager', 'developer', 'viewer')
  @ApiOperation({ summary: 'Create a review for an item' })
  async createReview(
    @Param('id') id: string,
    @Body() createReviewDto: CreateReviewDto,
    @OrganizationContext() organizationId: string,
    @CurrentUser() user: any,
  ) {
    return this.marketplaceService.createReview(id, createReviewDto, organizationId, user.id);
  }

  @Put('reviews/:reviewId')
  @Roles('admin', 'manager', 'developer', 'viewer')
  @ApiOperation({ summary: 'Update a review' })
  async updateReview(
    @Param('reviewId') reviewId: string,
    @Body() updateReviewDto: UpdateReviewDto,
    @CurrentUser() user: any,
  ) {
    return this.marketplaceService.updateReview(reviewId, updateReviewDto, user.id);
  }

  @Delete('reviews/:reviewId')
  @Roles('admin', 'manager', 'developer', 'viewer')
  @ApiOperation({ summary: 'Delete a review' })
  @HttpCode(HttpStatus.NO_CONTENT)
  async deleteReview(
    @Param('reviewId') reviewId: string,
    @CurrentUser() user: any,
  ) {
    return this.marketplaceService.deleteReview(reviewId, user.id);
  }

  @Post('reviews/:reviewId/moderate')
  @Roles('admin')
  @ApiOperation({ summary: 'Moderate a review' })
  async moderateReview(
    @Param('reviewId') reviewId: string,
    @Body() body: { status: string; notes?: string },
    @CurrentUser() user: any,
  ) {
    return this.marketplaceService.moderateReview(reviewId, body.status as any, user.id, body.notes);
  }

  @Get('items/:id/reviews')
  @Roles('admin', 'manager', 'developer', 'viewer')
  @ApiOperation({ summary: 'Get reviews for an item' })
  @ApiQuery({ name: 'status', required: false, enum: ['pending', 'approved', 'rejected', 'flagged'] })
  async getReviews(
    @Param('id') id: string,
    @Query('status') status?: string,
    @OrganizationContext() organizationId?: string,
  ) {
    return this.marketplaceService.getReviews(id, organizationId, status as any);
  }

  // ==================== FAVORITES ====================

  @Post('items/:id/favorite')
  @Roles('admin', 'manager', 'developer', 'viewer')
  @ApiOperation({ summary: 'Toggle favorite status for an item' })
  async toggleFavorite(
    @Param('id') id: string,
    @OrganizationContext() organizationId: string,
    @CurrentUser() user: any,
  ) {
    return this.marketplaceService.toggleFavorite(id, organizationId, user.id);
  }

  @Get('favorites')
  @Roles('admin', 'manager', 'developer', 'viewer')
  @ApiOperation({ summary: 'Get user favorites' })
  async getFavorites(
    @OrganizationContext() organizationId: string,
    @CurrentUser() user: any,
  ) {
    return this.marketplaceService.getFavorites(organizationId, user.id);
  }

  @Get('items/:id/favorited')
  @Roles('admin', 'manager', 'developer', 'viewer')
  @ApiOperation({ summary: 'Check if item is favorited by user' })
  async isFavorited(
    @Param('id') id: string,
    @CurrentUser() user: any,
  ) {
    return this.marketplaceService.isFavorited(id, user.id);
  }

  // ==================== COLLECTIONS ====================

  @Post('collections')
  @Roles('admin', 'manager', 'developer', 'viewer')
  @ApiOperation({ summary: 'Create a new collection' })
  async createCollection(
    @Body() createCollectionDto: CreateCollectionDto,
    @OrganizationContext() organizationId: string,
    @CurrentUser() user: any,
  ) {
    return this.marketplaceService.createCollection(createCollectionDto, organizationId, user.id);
  }

  @Get('collections')
  @Roles('admin', 'manager', 'developer', 'viewer')
  @ApiOperation({ summary: 'Get collections' })
  @ApiQuery({ name: 'userId', required: false })
  @ApiQuery({ name: 'isPublic', required: false, type: Boolean })
  async getCollections(
    @Query('userId') userId?: string,
    @Query('isPublic') isPublic?: boolean,
    @OrganizationContext() organizationId?: string,
  ) {
    return this.marketplaceService.getCollections(organizationId, userId, isPublic);
  }

  @Post('collections/:collectionId/items')
  @Roles('admin', 'manager', 'developer', 'viewer')
  @ApiOperation({ summary: 'Add item to collection' })
  async addToCollection(
    @Param('collectionId') collectionId: string,
    @Body() addToCollectionDto: AddToCollectionDto,
    @OrganizationContext() organizationId: string,
    @CurrentUser() user: any,
  ) {
    return this.marketplaceService.addToCollection(collectionId, addToCollectionDto, organizationId, user.id);
  }

  @Delete('collections/:collectionId/items/:itemId')
  @Roles('admin', 'manager', 'developer', 'viewer')
  @ApiOperation({ summary: 'Remove item from collection' })
  @HttpCode(HttpStatus.NO_CONTENT)
  async removeFromCollection(
    @Param('collectionId') collectionId: string,
    @Param('itemId') itemId: string,
    @CurrentUser() user: any,
  ) {
    return this.marketplaceService.removeFromCollection(collectionId, itemId, user.id);
  }

  // ==================== PURCHASES ====================

  @Post('items/:id/purchase')
  @Roles('admin', 'manager', 'developer')
  @ApiOperation({ summary: 'Purchase marketplace item' })
  async purchaseItem(
    @Param('id') id: string,
    @Body() purchaseDto: PurchaseItemDto,
    @OrganizationContext() organizationId: string,
    @CurrentUser() user: any,
  ) {
    return this.marketplaceService.purchaseItem(id, purchaseDto, organizationId, user.id);
  }

  @Get('purchases')
  @Roles('admin', 'manager', 'developer', 'viewer')
  @ApiOperation({ summary: 'Get organization purchases' })
  async getPurchases(
    @OrganizationContext() organizationId: string,
    @CurrentUser() user: any,
  ) {
    return this.marketplaceService.getPurchases(organizationId, user.id);
  }

  // ==================== ANALYTICS ====================

  @Post('analytics/events')
  @Roles('admin', 'manager', 'developer', 'viewer')
  @ApiOperation({ summary: 'Track analytics event' })
  @HttpCode(HttpStatus.NO_CONTENT)
  async trackEvent(
    @Body() eventDto: MarketplaceAnalyticsEventDto,
    @OrganizationContext() organizationId?: string,
    @CurrentUser() user?: any,
  ) {
    return this.marketplaceService.trackEvent(eventDto, organizationId, user?.id);
  }

  @Get('items/:id/analytics')
  @Roles('admin', 'manager', 'developer')
  @ApiOperation({ summary: 'Get item analytics' })
  @ApiQuery({ name: 'days', required: false, type: Number })
  async getItemAnalytics(
    @Param('id') id: string,
    @Query('days') days = 30,
    @OrganizationContext() organizationId: string,
  ) {
    return this.marketplaceService.getItemAnalytics(id, organizationId, days);
  }
}