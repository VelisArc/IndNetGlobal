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
  IntegrationConnector,
  IntegrationConnectorVersion,
  IntegrationConnectorInstallation,
  IntegrationConnectorReview,
  ConnectorCategory,
  ConnectorStatus,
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
  @ApiResponse({ status: 201, type: IntegrationConnector })
  async createIntegration(
    @Body() data: Record<string, any>,
    @Request() req?: any,
    @CurrentUser() user?: any,
  ) {
    const orgId = req.user.organization_id || req.user.organizationId;
    return this.service.createIntegration(orgId, orgId, data, user?.id || req.user.id);
  }

  @Get('integrations')
  @Roles('admin', 'owner', 'manager', 'member', 'viewer')
  @ApiOperation({ summary: 'List integrations' })
  @ApiResponse({ status: 200 })
  @ApiQuery({ name: 'category', required: false, enum: ConnectorCategory })
  @ApiQuery({ name: 'type', required: false })
  @ApiQuery({ name: 'status', required: false, enum: ConnectorStatus })
  @ApiQuery({ name: 'publisherId', required: false })
  @ApiQuery({ name: 'search', required: false })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiQuery({ name: 'sortBy', required: false })
  @ApiQuery({ name: 'sortOrder', required: false, enum: ['ASC', 'DESC'] })
  async getIntegrations(@Query() query: any, @Request() req?: any) {
    const orgId = req.user.organization_id || req.user.organizationId;
    return this.service.getIntegrations(orgId, query);
  }

  @Get('integrations/search')
  @Roles('admin', 'owner', 'manager', 'member', 'viewer')
  @ApiOperation({ summary: 'Search integrations' })
  @ApiResponse({ status: 200 })
  @ApiQuery({ name: 'q', required: true })
  async searchIntegrations(
    @Query('q') query: string,
    @Query() options: any,
    @Request() req?: any,
  ) {
    const orgId = req.user.organization_id || req.user.organizationId;
    return this.service.searchIntegrations(orgId, query, options);
  }

  @Get('integrations/:id')
  @Roles('admin', 'owner', 'manager', 'member', 'viewer')
  @ApiOperation({ summary: 'Get an integration by ID' })
  @ApiResponse({ status: 200, type: IntegrationConnector })
  async getIntegration(@Param('id', ParseUUIDPipe) id: string, @Request() req?: any) {
    const orgId = req.user.organization_id || req.user.organizationId;
    return this.service.getIntegration(id, orgId);
  }

  @Put('integrations/:id')
  @Roles('admin', 'owner', 'manager')
  @ApiOperation({ summary: 'Update an integration' })
  @ApiResponse({ status: 200, type: IntegrationConnector })
  async updateIntegration(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() data: Record<string, any>,
    @Request() req?: any,
    @CurrentUser() user?: any,
  ) {
    const orgId = req.user.organization_id || req.user.organizationId;
    return this.service.updateIntegration(id, orgId, data, user?.id || req.user.id);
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
    const orgId = req.user.organization_id || req.user.organizationId;
    return this.service.deleteIntegration(orgId, id, user?.id || req.user.id);
  }

  @Post('integrations/:id/submit-review')
  @Roles('admin', 'owner', 'manager')
  @ApiOperation({ summary: 'Submit integration for review' })
  @ApiResponse({ status: 200, type: IntegrationConnector })
  async submitForReview(
    @Param('id', ParseUUIDPipe) id: string,
    @Request() req?: any,
    @CurrentUser() user?: any,
  ) {
    const orgId = req.user.organization_id || req.user.organizationId;
    return this.service.submitForReview(id, orgId, user?.id || req.user.id);
  }

  @Post('integrations/:id/approve')
  @Roles('admin', 'owner')
  @ApiOperation({ summary: 'Approve an integration (admin only)' })
  @ApiResponse({ status: 200, type: IntegrationConnector })
  async approveIntegration(
    @Param('id', ParseUUIDPipe) id: string,
    @Request() req?: any,
    @CurrentUser() user?: any,
  ) {
    const orgId = req.user.organization_id || req.user.organizationId;
    return this.service.approveIntegration(orgId, id, user?.id || req.user.id);
  }

  @Post('integrations/:id/reject')
  @Roles('admin', 'owner')
  @ApiOperation({ summary: 'Reject an integration (admin only)' })
  @ApiResponse({ status: 200, type: IntegrationConnector })
  async rejectIntegration(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() data: { reason: string },
    @Request() req?: any,
    @CurrentUser() user?: any,
  ) {
    const orgId = req.user.organization_id || req.user.organizationId;
    return this.service.rejectIntegration(id, orgId, user?.id || req.user.id, data.reason);
  }

  @Post('integrations/:id/publish')
  @Roles('admin', 'owner', 'manager')
  @ApiOperation({ summary: 'Publish an integration' })
  @ApiResponse({ status: 200, type: IntegrationConnector })
  async publishIntegration(
    @Param('id', ParseUUIDPipe) id: string,
    @Request() req?: any,
    @CurrentUser() user?: any,
  ) {
    const orgId = req.user.organization_id || req.user.organizationId;
    return this.service.publishIntegration(orgId, id, user?.id || req.user.id);
  }

  // ==================== VERSION MANAGEMENT ====================

  @Post('integrations/:integrationId/versions')
  @Roles('admin', 'owner', 'manager')
  @ApiOperation({ summary: 'Create a new version' })
  @ApiResponse({ status: 201, type: IntegrationConnectorVersion })
  async createVersion(
    @Param('integrationId', ParseUUIDPipe) integrationId: string,
    @Body() data: { version: string; changelog?: string; manifest?: Record<string, any>; configuration?: Record<string, any> },
    @Request() req?: any,
    @CurrentUser() user?: any,
  ) {
    const orgId = req.user.organization_id || req.user.organizationId;
    return this.service.createIntegrationVersion(integrationId, orgId, data, user?.id || req.user.id);
  }

  @Get('integrations/:integrationId/versions')
  @Roles('admin', 'owner', 'manager', 'member', 'viewer')
  @ApiOperation({ summary: 'Get versions for an integration' })
  @ApiResponse({ status: 200, type: [IntegrationConnectorVersion] })
  async getVersions(@Param('integrationId', ParseUUIDPipe) integrationId: string, @Request() req?: any) {
    const orgId = req.user.organization_id || req.user.organizationId;
    return this.service.getVersions(integrationId, orgId);
  }

  @Post('versions/:id/publish')
  @Roles('admin', 'owner', 'manager')
  @ApiOperation({ summary: 'Publish a version' })
  @ApiResponse({ status: 200, type: IntegrationConnectorVersion })
  async publishVersion(@Param('id', ParseUUIDPipe) id: string, @Request() req?: any, @CurrentUser() user?: any) {
    const orgId = req.user.organization_id || req.user.organizationId;
    return this.service.publishVersion(orgId, id, user?.id || req.user.id);
  }

  // ==================== INSTALLATION MANAGEMENT ====================

  @Post('integrations/:id/install')
  @Roles('admin', 'owner', 'manager')
  @ApiOperation({ summary: 'Install an integration' })
  @ApiResponse({ status: 201, type: IntegrationConnectorInstallation })
  async installIntegration(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() data: { versionId?: string; configuration?: Record<string, any>; credentials?: Record<string, any>; customConfig?: Record<string, any> },
    @Request() req?: any,
    @CurrentUser() user?: any,
  ) {
    const orgId = req.user.organization_id || req.user.organizationId;
    return this.service.installIntegration(id, orgId, data, user?.id || req.user.id);
  }

  @Get('installations')
  @Roles('admin', 'owner', 'manager', 'member', 'viewer')
  @ApiOperation({ summary: 'List installations' })
  @ApiResponse({ status: 200, type: [IntegrationConnectorInstallation] })
  async getInstallations(@Query('status') status?: string, @Request() req?: any) {
    const orgId = req.user.organization_id || req.user.organizationId;
    return this.service.getInstallations(orgId, status);
  }

  @Get('installations/:id')
  @Roles('admin', 'owner', 'manager', 'member', 'viewer')
  @ApiOperation({ summary: 'Get an installation by ID' })
  @ApiResponse({ status: 200, type: IntegrationConnectorInstallation })
  async getInstallation(@Param('id', ParseUUIDPipe) id: string, @Request() req?: any) {
    const orgId = req.user.organization_id || req.user.organizationId;
    return this.service.getInstallation(id, orgId);
  }

  @Put('installations/:id')
  @Roles('admin', 'owner', 'manager')
  @ApiOperation({ summary: 'Update an installation' })
  @ApiResponse({ status: 200, type: IntegrationConnectorInstallation })
  async updateInstallation(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() data: { configuration?: Record<string, any>; credentials?: Record<string, any>; customConfig?: Record<string, any> },
    @Request() req?: any,
    @CurrentUser() user?: any,
  ) {
    const orgId = req.user.organization_id || req.user.organizationId;
    return this.service.updateInstallation(id, orgId, data, user?.id || req.user.id);
  }

  @Delete('installations/:id')
  @Roles('admin', 'owner', 'manager')
  @ApiOperation({ summary: 'Uninstall an integration' })
  @ApiResponse({ status: 204 })
  @HttpCode(HttpStatus.NO_CONTENT)
  async uninstallIntegration(@Param('id', ParseUUIDPipe) id: string, @Request() req?: any, @CurrentUser() user?: any): Promise<void> {
    const orgId = req.user.organization_id || req.user.organizationId;
    return this.service.uninstallIntegration(orgId, id, user?.id || req.user.id);
  }

  @Post('installations/:id/sync')
  @Roles('admin', 'owner', 'manager')
  @ApiOperation({ summary: 'Sync an installation' })
  @ApiResponse({ status: 200 })
  async syncInstallation(@Param('id', ParseUUIDPipe) id: string, @Request() req?: any) {
    const orgId = req.user.organization_id || req.user.organizationId;
    return this.service.syncInstallation(id, orgId);
  }

  // ==================== REVIEWS ====================

  @Post('integrations/:id/reviews')
  @Roles('admin', 'owner', 'manager', 'member')
  @ApiOperation({ summary: 'Create a review' })
  @ApiResponse({ status: 201, type: IntegrationConnectorReview })
  async createReview(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() data: { rating: number; title?: string; comment?: string },
    @Request() req?: any,
    @CurrentUser() user?: any,
  ) {
    const orgId = req.user.organization_id || req.user.organizationId;
    return this.service.createIntegrationReview(id, orgId, data, user?.id || req.user.id);
  }

  @Get('integrations/:id/reviews')
  @Roles('admin', 'owner', 'manager', 'member', 'viewer')
  @ApiOperation({ summary: 'Get reviews for an integration' })
  @ApiResponse({ status: 200, type: [IntegrationConnectorReview] })
  async getReviews(@Param('id', ParseUUIDPipe) id: string, @Request() req?: any) {
    const orgId = req.user.organization_id || req.user.organizationId;
    return this.service.getReviews(id, orgId);
  }

  @Put('reviews/:id/moderate')
  @Roles('admin', 'owner')
  @ApiOperation({ summary: 'Moderate a review (admin only)' })
  @ApiResponse({ status: 200, type: IntegrationConnectorReview })
  async moderateReview(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() data: { status: string; notes?: string },
    @Request() req?: any,
    @CurrentUser() user?: any,
  ) {
    const orgId = req.user.organization_id || req.user.organizationId;
    return this.service.moderateReview(id, orgId, data, user?.id || req.user.id);
  }

  // ==================== CATEGORIES ====================

  @Post('categories')
  @Roles('admin', 'owner')
  @ApiOperation({ summary: 'Create a category' })
  @ApiResponse({ status: 201 })
  async createCategory(
    @Body() data: { name: string; description?: string; parentId?: string; icon?: Record<string, any>; order?: number },
    @Request() req?: any,
    @CurrentUser() user?: any,
  ) {
    const orgId = req.user.organization_id || req.user.organizationId;
    return this.service.createCategory(orgId, data, user?.id || req.user.id);
  }

  @Get('categories')
  @Roles('admin', 'owner', 'manager', 'member', 'viewer')
  @ApiOperation({ summary: 'Get categories' })
  @ApiResponse({ status: 200 })
  async getCategories(@Query('parentId') parentId?: string, @Request() req?: any) {
    const orgId = req.user.organization_id || req.user.organizationId;
    return this.service.getCategories(orgId, parentId);
  }

  @Get('categories/tree')
  @Roles('admin', 'owner', 'manager', 'member', 'viewer')
  @ApiOperation({ summary: 'Get category tree' })
  @ApiResponse({ status: 200 })
  async getCategoryTree(@Request() req?: any) {
    const orgId = req.user.organization_id || req.user.organizationId;
    return this.service.getCategoryTree(orgId);
  }

  // ==================== COLLECTIONS ====================

  @Post('collections')
  @Roles('admin', 'owner', 'manager')
  @ApiOperation({ summary: 'Create a collection' })
  @ApiResponse({ status: 201 })
  async createCollection(
    @Body() data: { name: string; description?: string; logo?: Record<string, any>; integrationIds?: string[]; isPublic?: boolean; isFeatured?: boolean },
    @Request() req?: any,
    @CurrentUser() user?: any,
  ) {
    const orgId = req.user.organization_id || req.user.organizationId;
    return this.service.createCollection(orgId, data, user?.id || req.user.id);
  }

  @Get('collections')
  @Roles('admin', 'owner', 'manager', 'member', 'viewer')
  @ApiOperation({ summary: 'List collections' })
  @ApiResponse({ status: 200 })
  async getCollections(@Query('isPublic') isPublic?: boolean, @Request() req?: any) {
    const orgId = req.user.organization_id || req.user.organizationId;
    return this.service.getCollections(orgId, isPublic);
  }

  @Post('collections/:id/integrations')
  @Roles('admin', 'owner', 'manager')
  @ApiOperation({ summary: 'Add integration to collection' })
  @ApiResponse({ status: 200 })
  async addToCollection(@Param('id', ParseUUIDPipe) id: string, @Body() data: { integrationId: string }, @Request() req?: any) {
    const orgId = req.user.organization_id || req.user.organizationId;
    return this.service.addToCollection(id, orgId, data.integrationId);
  }

  @Delete('collections/:id/integrations/:integrationId')
  @Roles('admin', 'owner', 'manager')
  @ApiOperation({ summary: 'Remove integration from collection' })
  @ApiResponse({ status: 200 })
  async removeFromCollection(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('integrationId', ParseUUIDPipe) integrationId: string,
    @Request() req?: any,
  ) {
    const orgId = req.user.organization_id || req.user.organizationId;
    return this.service.removeFromCollection(id, orgId, integrationId);
  }

  // ==================== DEVELOPER PROFILE ====================

  @Get('developer/profile')
  @Roles('admin', 'owner', 'manager', 'member', 'viewer')
  @ApiOperation({ summary: 'Get developer profile' })
  @ApiResponse({ status: 200 })
  async getDeveloperProfile(@Request() req?: any) {
    const orgId = req.user.organization_id || req.user.organizationId;
    return this.service.getDeveloperProfile(orgId);
  }

  @Put('developer/profile')
  @Roles('admin', 'owner', 'manager')
  @ApiOperation({ summary: 'Update developer profile' })
  @ApiResponse({ status: 200 })
  async updateDeveloperProfile(
    @Body() data: { displayName?: string; bio?: string; logo?: Record<string, any>; socialLinks?: Record<string, any> },
    @Request() req?: any,
    @CurrentUser() user?: any,
  ) {
    const orgId = req.user.organization_id || req.user.organizationId;
    return this.service.updateDeveloperProfile(orgId, data, user?.id || req.user.id);
  }

  @Get('developer/integrations')
  @Roles('admin', 'owner', 'manager', 'member', 'viewer')
  @ApiOperation({ summary: 'Get developer integrations' })
  @ApiResponse({ status: 200 })
  async getDeveloperIntegrations(@Request() req?: any) {
    const orgId = req.user.organization_id || req.user.organizationId;
    return this.service.getDeveloperIntegrations(orgId, orgId);
  }

  // ==================== ANALYTICS ====================

  @Get('integrations/:id/analytics')
  @Roles('admin', 'owner', 'manager', 'viewer')
  @ApiOperation({ summary: 'Get integration analytics' })
  @ApiResponse({ status: 200 })
  @ApiQuery({ name: 'startDate', required: false })
  @ApiQuery({ name: 'endDate', required: false })
  async getAnalytics(
    @Param('id', ParseUUIDPipe) id: string,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
    @Request() req?: any,
  ) {
    const orgId = req.user.organization_id || req.user.organizationId;
    const end = endDate ? new Date(endDate) : new Date();
    const start = startDate ? new Date(startDate) : new Date(end.getTime() - 30 * 24 * 60 * 60 * 1000);
    return this.service.getAnalytics(id, orgId, start, end);
  }
}
