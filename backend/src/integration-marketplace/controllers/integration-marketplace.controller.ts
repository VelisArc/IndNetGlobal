import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
  Query,
  UseGuards,
  Request,
  HttpCode,
  HttpStatus,
  ParseUUIDPipe,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../../auth/guards/roles.guard';
import { Roles } from '../../auth/decorators/roles.decorator';
import { CurrentUser } from '../../auth/decorators/current-user.decorator';

import { IntegrationMarketplaceService } from '../services/integration-marketplace.service';
import {
  IntegrationEntity,
  IntegrationVersionEntity,
  IntegrationInstallationEntity,
  IntegrationReviewEntity,
  CategoryEntity,
  CollectionEntity,
  DeveloperProfileEntity,
  MarketplaceAnalyticsEntity,
  WebhookEventEntity,
  IntegrationCategory,
  IntegrationStatus,
  IntegrationType,
  AuthenticationType,
  InstallationStatus,
  ReviewStatus,
  VersionStatus,
  LogLevel,
} from '../entities/integration-marketplace.entity';

@ApiTags('Integration Marketplace')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('api/v1/private/integration-marketplace')
export class IntegrationMarketplaceController {
  constructor(private readonly service: IntegrationMarketplaceService) {}

  // ==================== INTEGRATION MANAGEMENT ====================

  @Post('integrations')
  @Roles('admin', 'owner', 'manager')
  @ApiOperation({ summary: 'Create a new integration' })
  @ApiResponse({ status: 201, type: IntegrationEntity })
  async createIntegration(
    @Body() data: {
      name: string;
      description?: string;
      longDescription?: string;
      category: IntegrationCategory;
      type: IntegrationType;
      manifest: Record<string, any>;
      configuration?: Record<string, any>;
      authenticationType: AuthenticationType;
      authenticationConfig?: Record<string, any>;
      oauthConfig?: Record<string, any>;
      permissions?: Record<string, any>;
      webhooks?: Record<string, any>;
      triggers?: Record<string, any>;
      actions?: Record<string, any>;
      dataMapping?: Record<string, any>;
      pricing?: Record<string, any>;
      isFree: boolean;
      priceMonthly: number;
      priceYearly: number;
      trialConfig?: Record<string, any>;
      requirements?: Record<string, any>;
      compatibility?: Record<string, any>;
      documentation?: Record<string, any>;
      logo?: Record<string, any>;
      screenshots?: Record<string, any>[];
      videoUrl?: Record<string, any>;
    },
    @Request() req?: any,
    @CurrentUser() user?: any,
  ): Promise<IntegrationEntity> {
    return this.service.createIntegration(
      req.user.organizationId,
      req.user.organizationId, // publisherId
      data,
      user.id,
    );
  }

  @Get('integrations')
  @Roles('admin', 'owner', 'manager', 'member', 'viewer')
  @ApiOperation({ summary: 'List integrations' })
  @ApiResponse({ status: 200 })
  @ApiQuery({ name: 'category', required: false, enum: IntegrationCategory })
  @ApiQuery({ name: 'type', required: false, enum: IntegrationType })
  @ApiQuery({ name: 'status', required: false, enum: IntegrationStatus })
  @ApiQuery({ name: 'publisherId', required: false })
  @ApiQuery({ name: 'search', required: false })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiQuery({ name: 'sortBy', required: false })
  @ApiQuery({ name: 'sortOrder', required: false, enum: ['ASC', 'DESC'] })
  async getIntegrations(
    @Query() query: any,
    @Request() req?: any,
  ) {
    return this.service.getIntegrations(req.user.organizationId, query);
  }

  @Get('integrations/search')
  @Roles('admin', 'owner', 'manager', 'member', 'viewer')
  @ApiOperation({ summary: 'Search integrations' })
  @ApiResponse({ status: 200 })
  @ApiQuery({ name: 'q', required: true })
  @ApiQuery({ name: 'category', required: false, enum: IntegrationCategory })
  @ApiQuery({ name: 'type', required: false, enum: IntegrationType })
  @ApiQuery({ name: 'isFree', required: false, type: Boolean })
  @ApiQuery({ name: 'minRating', required: false, type: Number })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  async searchIntegrations(
    @Query('q') query: string,
    @Query() options: any,
    @Request() req?: any,
  ) {
    return this.service.searchIntegrations(req.user.organizationId, query, options);
  }

  @Get('integrations/:id')
  @Roles('admin', 'owner', 'manager', 'member', 'viewer')
  @ApiOperation({ summary: 'Get an integration by ID' })
  @ApiResponse({ status: 200, type: IntegrationEntity })
  async getIntegration(
    @Param('id', ParseUUIDPipe) id: string,
    @Request() req?: any,
  ): Promise<IntegrationEntity> {
    return this.service.getIntegration(id, req.user.organizationId);
  }

  @Put('integrations/:id')
  @Roles('admin', 'owner', 'manager')
  @ApiOperation({ summary: 'Update an integration' })
  @ApiResponse({ status: 200, type: IntegrationEntity })
  async updateIntegration(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() data: Partial<IntegrationEntity>,
    @Request() req?: any,
    @CurrentUser() user?: any,
  ): Promise<IntegrationEntity> {
    return this.service.updateIntegration(id, req.user.organizationId, data, user.id);
  }

  @Delete('integrations/:id')
  @Roles('admin', 'owner')
  @ApiOperation({ summary: 'Delete an integration' })
  @ApiResponse({ status: 204 })
  @HttpCode(HttpStatus.NO_CONTENT)
  async deleteIntegration(
    @Param('id', ParseUUIDPipe) id: string,
    @Request() req?: any,
    @CurrentUser() user?: any,
  ): Promise<void> {
    return this.service.deleteIntegration(req.user.organizationId, id, user.id);
  }

  @Post('integrations/:id/submit-review')
  @Roles('admin', 'owner', 'manager')
  @ApiOperation({ summary: 'Submit integration for review' })
  @ApiResponse({ status: 200, type: IntegrationEntity })
  async submitForReview(
    @Param('id', ParseUUIDPipe) id: string,
    @Request() req?: any,
    @CurrentUser() user?: any,
  ): Promise<IntegrationEntity> {
    return this.service.submitForReview(req.user.organizationId, id, user.id);
  }

  @Post('integrations/:id/approve')
  @Roles('admin', 'owner')
  @ApiOperation({ summary: 'Approve an integration (admin only)' })
  @ApiResponse({ status: 200, type: IntegrationEntity })
  async approveIntegration(
    @Param('id', ParseUUIDPipe) id: string,
    @Request() req?: any,
    @CurrentUser() user?: any,
  ): Promise<IntegrationEntity> {
    return this.service.approveIntegration(req.user.organizationId, id, user.id);
  }

  @Post('integrations/:id/reject')
  @Roles('admin', 'owner')
  @ApiOperation({ summary: 'Reject an integration (admin only)' })
  @ApiResponse({ status: 200, type: IntegrationEntity })
  async rejectIntegration(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() data: { reason: string },
    @Request() req?: any,
    @CurrentUser() user?: any,
  ): Promise<IntegrationEntity> {
    return this.service.rejectIntegration(id, req.user.organizationId, user.id, data.reason);
  }

  @Post('integrations/:id/publish')
  @Roles('admin', 'owner', 'manager')
  @ApiOperation({ summary: 'Publish an integration' })
  @ApiResponse({ status: 200, type: IntegrationEntity })
  async publishIntegration(
    @Param('id', ParseUUIDPipe) id: string,
    @Request() req?: any,
    @CurrentUser() user?: any,
  ): Promise<IntegrationEntity> {
    return this.service.publishIntegration(req.user.organizationId, id, user.id);
  }

  // ==================== VERSION MANAGEMENT ====================

  @Post('integrations/:integrationId/versions')
  @Roles('admin', 'owner', 'manager')
  @ApiOperation({ summary: 'Create a new version' })
  @ApiResponse({ status: 201, type: IntegrationVersionEntity })
  async createVersion(
    @Param('integrationId', ParseUUIDPipe) integrationId: string,
    @Body() data: {
      version: string;
      changelog?: string;
      manifest: Record<string, any>;
      configuration?: Record<string, any>;
    },
    @Request() req?: any,
    @CurrentUser() user?: any,
  ): Promise<IntegrationVersionEntity> {
    return this.service.createVersion(integrationId, req.user.organizationId, data, user.id);
  }

  @Get('integrations/:integrationId/versions')
  @Roles('admin', 'owner', 'manager', 'member', 'viewer')
  @ApiOperation({ summary: 'Get versions for an integration' })
  @ApiResponse({ status: 200, type: [IntegrationVersionEntity] })
  async getVersions(
    @Param('integrationId', ParseUUIDPipe) integrationId: string,
    @Request() req?: any,
  ): Promise<IntegrationVersionEntity[]> {
    return this.service.getVersions(integrationId, req.user.organizationId);
  }

  @Post('versions/:id/publish')
  @Roles('admin', 'owner', 'manager')
  @ApiOperation({ summary: 'Publish a version' })
  @ApiResponse({ status: 200, type: IntegrationVersionEntity })
  async publishVersion(
    @Param('id', ParseUUIDPipe) id: string,
    @Request() req?: any,
    @CurrentUser() user?: any,
  ): Promise<IntegrationVersionEntity> {
    return this.service.publishVersion(req.user.organizationId, id, user.id);
  }

  // ==================== INSTALLATION MANAGEMENT ====================

  @Post('integrations/:id/install')
  @Roles('admin', 'owner', 'manager')
  @ApiOperation({ summary: 'Install an integration' })
  @ApiResponse({ status: 201, type: IntegrationInstallationEntity })
  async installIntegration(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() data: {
      versionId?: string;
      configuration?: Record<string, any>;
      credentials?: Record<string, any>;
      customConfig?: Record<string, any>;
    },
    @Request() req?: any,
    @CurrentUser() user?: any,
  ): Promise<IntegrationInstallationEntity> {
    return this.service.installIntegration(id, req.user.organizationId, data, user.id);
  }

  @Get('installations')
  @Roles('admin', 'owner', 'manager', 'member', 'viewer')
  @ApiOperation({ summary: 'List installations' })
  @ApiResponse({ status: 200, type: [IntegrationInstallationEntity] })
  @ApiQuery({ name: 'status', required: false, enum: InstallationStatus })
  async getInstallations(
    @Query('status') status?: InstallationStatus,
    @Request() req?: any,
  ): Promise<IntegrationInstallationEntity[]> {
    return this.service.getInstallations(req.user.organizationId, status);
  }

  @Get('installations/:id')
  @Roles('admin', 'owner', 'manager', 'member', 'viewer')
  @ApiOperation({ summary: 'Get an installation by ID' })
  @ApiResponse({ status: 200, type: IntegrationInstallationEntity })
  async getInstallation(
    @Param('id', ParseUUIDPipe) id: string,
    @Request() req?: any,
  ): Promise<IntegrationInstallationEntity> {
    return this.service.getInstallation(id, req.user.organizationId);
  }

  @Put('installations/:id')
  @Roles('admin', 'owner', 'manager')
  @ApiOperation({ summary: 'Update an installation' })
  @ApiResponse({ status: 200, type: IntegrationInstallationEntity })
  async updateInstallation(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() data: {
      configuration?: Record<string, any>;
      credentials?: Record<string, any>;
      customConfig?: Record<string, any>;
    },
    @Request() req?: any,
    @CurrentUser() user?: any,
  ): Promise<IntegrationInstallationEntity> {
    return this.service.updateInstallation(id, req.user.organizationId, data, user.id);
  }

  @Delete('installations/:id')
  @Roles('admin', 'owner', 'manager')
  @ApiOperation({ summary: 'Uninstall an integration' })
  @ApiResponse({ status: 204 })
  @HttpCode(HttpStatus.NO_CONTENT)
  async uninstallIntegration(
    @Param('id', ParseUUIDPipe) id: string,
    @Request() req?: any,
    @CurrentUser() user?: any,
  ): Promise<void> {
    return this.service.uninstallIntegration(req.user.organizationId, id, user.id);
  }

  @Post('installations/:id/sync')
  @Roles('admin', 'owner', 'manager')
  @ApiOperation({ summary: 'Sync an installation' })
  @ApiResponse({ status: 200 })
  async syncInstallation(
    @Param('id', ParseUUIDPipe) id: string,
    @Request() req?: any,
  ) {
    return this.service.syncInstallation(id, req.user.organizationId);
  }

  // ==================== REVIEWS ====================

  @Post('integrations/:id/reviews')
  @Roles('admin', 'owner', 'manager', 'member')
  @ApiOperation({ summary: 'Create a review' })
  @ApiResponse({ status: 201, type: IntegrationReviewEntity })
  async createReview(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() data: {
      rating: number;
      title?: string;
      comment?: string;
    },
    @Request() req?: any,
    @CurrentUser() user?: any,
  ): Promise<IntegrationReviewEntity> {
    return this.service.createReview(id, req.user.organizationId, data, user.id);
  }

  @Get('integrations/:id/reviews')
  @Roles('admin', 'owner', 'manager', 'member', 'viewer')
  @ApiOperation({ summary: 'Get reviews for an integration' })
  @ApiResponse({ status: 200, type: [IntegrationReviewEntity] })
  async getReviews(
    @Param('id', ParseUUIDPipe) id: string,
    @Request() req?: any,
  ): Promise<IntegrationReviewEntity[]> {
    return this.service.getReviews(id, req.user.organizationId);
  }

  @Put('reviews/:id/moderate')
  @Roles('admin', 'owner')
  @ApiOperation({ summary: 'Moderate a review (admin only)' })
  @ApiResponse({ status: 200, type: IntegrationReviewEntity })
  async moderateReview(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() data: { status: ReviewStatus; notes?: string },
    @Request() req?: any,
    @CurrentUser() user?: any,
  ): Promise<IntegrationReviewEntity> {
    return this.service.moderateReview(id, req.user.organizationId, data, user.id);
  }

  // ==================== CATEGORIES ====================

  @Post('categories')
  @Roles('admin', 'owner')
  @ApiOperation({ summary: 'Create a category' })
  @ApiResponse({ status: 201, type: CategoryEntity })
  async createCategory(
    @Body() data: {
      name: string;
      description?: string;
      parentId?: string;
      icon?: Record<string, any>;
      order?: number;
    },
    @Request() req?: any,
    @CurrentUser() user?: any,
  ): Promise<CategoryEntity> {
    return this.service.createCategory(req.user.organizationId, data, user.id);
  }

  @Get('categories')
  @Roles('admin', 'owner', 'manager', 'member', 'viewer')
  @ApiOperation({ summary: 'Get categories' })
  @ApiResponse({ status: 200, type: [CategoryEntity] })
  @ApiQuery({ name: 'parentId', required: false })
  async getCategories(
    @Query('parentId') parentId?: string,
    @Request() req?: any,
  ): Promise<CategoryEntity[]> {
    return this.service.getCategories(req.user.organizationId, parentId);
  }

  @Get('categories/tree')
  @Roles('admin', 'owner', 'manager', 'member', 'viewer')
  @ApiOperation({ summary: 'Get category tree' })
  @ApiResponse({ status: 200, type: [CategoryEntity] })
  async getCategoryTree(
    @Request() req?: any,
  ): Promise<CategoryEntity[]> {
    return this.service.getCategoryTree(req.user.organizationId);
  }

  // ==================== COLLECTIONS ====================

  @Post('collections')
  @Roles('admin', 'owner', 'manager')
  @ApiOperation({ summary: 'Create a collection' })
  @ApiResponse({ status: 201, type: CollectionEntity })
  async createCollection(
    @Body() data: {
      name: string;
      description?: string;
      logo?: Record<string, any>;
      integrationIds?: string[];
      isPublic?: boolean;
      isFeatured?: boolean;
    },
    @Request() req?: any,
    @CurrentUser() user?: any,
  ): Promise<CollectionEntity> {
    return this.service.createCollection(req.user.organizationId, data, user.id);
  }

  @Get('collections')
  @Roles('admin', 'owner', 'manager', 'member', 'viewer')
  @ApiOperation({ summary: 'List collections' })
  @ApiResponse({ status: 200, type: [CollectionEntity] })
  @ApiQuery({ name: 'isPublic', required: false, type: Boolean })
  async getCollections(
    @Query('isPublic') isPublic?: boolean,
    @Request() req?: any,
  ): Promise<CollectionEntity[]> {
    return this.service.getCollections(req.user.organizationId, isPublic);
  }

  @Post('collections/:id/integrations')
  @Roles('admin', 'owner', 'manager')
  @ApiOperation({ summary: 'Add integration to collection' })
  @ApiResponse({ status: 200, type: CollectionEntity })
  async addToCollection(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() data: { integrationId: string },
    @Request() req?: any,
  ): Promise<CollectionEntity> {
    return this.service.addToCollection(id, req.user.organizationId, data.integrationId);
  }

  @Delete('collections/:id/integrations/:integrationId')
  @Roles('admin', 'owner', 'manager')
  @ApiOperation({ summary: 'Remove integration from collection' })
  @ApiResponse({ status: 200, type: CollectionEntity })
  async removeFromCollection(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('integrationId', ParseUUIDPipe) integrationId: string,
    @Request() req?: any,
  ): Promise<CollectionEntity> {
    return this.service.removeFromCollection(id, req.user.organizationId, integrationId);
  }

  // ==================== DEVELOPER PROFILE ====================

  @Get('developer/profile')
  @Roles('admin', 'owner', 'manager', 'member', 'viewer')
  @ApiOperation({ summary: 'Get developer profile' })
  @ApiResponse({ status: 200, type: DeveloperProfileEntity })
  async getDeveloperProfile(
    @Request() req?: any,
  ): Promise<DeveloperProfileEntity | null> {
    return this.service.getDeveloperProfile(req.user.organizationId);
  }

  @Put('developer/profile')
  @Roles('admin', 'owner', 'manager')
  @ApiOperation({ summary: 'Update developer profile' })
  @ApiResponse({ status: 200, type: DeveloperProfileEntity })
  async updateDeveloperProfile(
    @Body() data: {
      displayName?: string;
      bio?: string;
      logo?: Record<string, any>;
      socialLinks?: Record<string, any>;
    },
    @Request() req?: any,
    @CurrentUser() user?: any,
  ): Promise<DeveloperProfileEntity> {
    return this.service.updateDeveloperProfile(req.user.organizationId, data, user.id);
  }

  @Get('developer/integrations')
  @Roles('admin', 'owner', 'manager', 'member', 'viewer')
  @ApiOperation({ summary: 'Get developer integrations' })
  @ApiResponse({ status: 200, type: [IntegrationEntity] })
  async getDeveloperIntegrations(
    @Request() req?: any,
  ): Promise<IntegrationEntity[]> {
    return this.service.getDeveloperIntegrations(req.user.organizationId, req.user.organizationId);
  }

  // ==================== ANALYTICS ====================

  @Get('integrations/:id/analytics')
  @Roles('admin', 'owner', 'manager', 'viewer')
  @ApiOperation({ summary: 'Get integration analytics' })
  @ApiResponse({ status: 200, type: [MarketplaceAnalyticsEntity] })
  @ApiQuery({ name: 'startDate', required: true })
  @ApiQuery({ name: 'endDate', required: true })
  async getAnalytics(
    @Param('id', ParseUUIDPipe) id: string,
    @Query('startDate') startDate: string,
    @Query('endDate') endDate: string,
    @Request() req?: any,
  ): Promise<MarketplaceAnalyticsEntity[]> {
    return this.service.getAnalytics(id, req.user.organizationId, new Date(startDate), new Date(endDate));
  }
}