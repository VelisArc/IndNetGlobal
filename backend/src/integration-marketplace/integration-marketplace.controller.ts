import {
  Controller,
  Get,
  Post,
  Put,
  Patch,
  Delete,
  Body,
  Param,
  Query,
  HttpCode,
  HttpStatus,
  UseGuards,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth } from '@nestjs/swagger';
import { JwtAuthGuard } from '../guards/jwt-auth.guard';
import { RolesGuard } from '../guards/roles.guard';
import { Roles } from '../decorators/roles.decorator';
import { CurrentUser } from '../decorators/current-user.decorator';
import { OrganizationScope } from '../decorators/organization-scope.decorator';
import { Role } from '../iam/enums/role.enum';
import { IntegrationMarketplaceService } from './services/integration-marketplace.service';
import {
  CreateConnectorDto,
  UpdateConnectorDto,
  PublishConnectorDto,
  InstallConnectorDto,
  CreateReviewDto,
  CreateCategoryDto,
  CreateTemplateDto,
  CreateFlowDto,
} from './services/integration-marketplace.service';
import * as __decoratedTypes0 from './services/integration-marketplace.service';
import { ConnectorCategory, ConnectorType, ConnectorStatus, AuthenticationType, InstallationStatus, SyncDirection } from './entities/integration-marketplace.entity';

@ApiTags('Integration Marketplace')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('api/v1/private/integration-marketplace')
export class IntegrationMarketplaceController {
  constructor(private marketplaceService: IntegrationMarketplaceService) {}

  @Get('stats')
  @Roles(Role.ORG_ADMIN, Role.PLATFORM_ADMIN)
  @ApiOperation({ summary: 'Get marketplace statistics' })
  async getStats() {
    return this.marketplaceService.getMarketplaceStats();
  }

  // ==================== CONNECTORS ====================

  @Post('connectors')
  @Roles(Role.ORG_ADMIN, Role.PLATFORM_ADMIN)
  @ApiOperation({ summary: 'Create a new connector' })
  async createConnector(
    @CurrentUser() user: any,
    @Body() dto: __decoratedTypes0.CreateConnectorDto,
  ) {
    return this.marketplaceService.createConnector(user.id, dto);
  }

  @Get('connectors')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER, Role.PLATFORM_ADMIN, Role.VIEWER)
  @ApiOperation({ summary: 'List connectors' })
  async findConnectors(
    @Query('category') category?: ConnectorCategory,
    @Query('connectorType') connectorType?: ConnectorType,
    @Query('status') status?: ConnectorStatus,
    @Query('publisherId') publisherId?: string,
    @Query('search') search?: string,
    @Query('tags') tags?: string,
    @Query('isVerified') isVerified?: string,
    @Query('isFeatured') isFeatured?: string,
    @Query('page') page = 1,
    @Query('limit') limit = 20,
    @Query('sortBy') sortBy = 'createdAt',
    @Query('sortOrder') sortOrder: 'ASC' | 'DESC' = 'DESC',
  ) {
    return this.marketplaceService.findConnectors({
      category: category as any,
      connectorType: connectorType as any,
      status: status as any,
      publisherId,
      search,
      tags: tags?.split(','),
      isVerified: isVerified === 'true',
      isFeatured: isFeatured === 'true',
      page: Number(page),
      limit: Number(limit),
      sortBy,
      sortOrder,
    });
  }

  @Get('connectors/:id')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER, Role.PLATFORM_ADMIN, Role.VIEWER)
  @ApiOperation({ summary: 'Get connector by ID' })
  async getConnector(@Param('id') id: string) {
    return this.marketplaceService.getConnector(id);
  }

  @Get('connectors/slug/:slug')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER, Role.PLATFORM_ADMIN, Role.VIEWER)
  @ApiOperation({ summary: 'Get connector by slug' })
  async getConnectorBySlug(@Param('slug') slug: string) {
    return this.marketplaceService.getConnectorBySlug(slug);
  }

  @Patch('connectors/:id')
  @Roles(Role.ORG_ADMIN, Role.PLATFORM_ADMIN)
  @ApiOperation({ summary: 'Update connector' })
  async updateConnector(
    @Param('id') id: string,
    @CurrentUser() user: any,
    @Body() dto: __decoratedTypes0.UpdateConnectorDto,
  ) {
    return this.marketplaceService.updateConnector(id, user.id, dto);
  }

  @Post('connectors/publish')
  @Roles(Role.ORG_ADMIN, Role.PLATFORM_ADMIN)
  @ApiOperation({ summary: 'Publish connector' })
  async publishConnector(
    @CurrentUser() user: any,
    @Body() dto: __decoratedTypes0.PublishConnectorDto,
  ) {
    return this.marketplaceService.publishConnector(user.id, dto);
  }

  @Post('connectors/:id/deprecate')
  @Roles(Role.ORG_ADMIN, Role.PLATFORM_ADMIN)
  @ApiOperation({ summary: 'Deprecate connector' })
  async deprecateConnector(
    @Param('id') id: string,
    @CurrentUser() user: any,
  ) {
    return this.marketplaceService.deprecateConnector(id, user.id);
  }

  // ==================== INSTALLATIONS ====================

  @Post('installations')
  @Roles(Role.ORG_ADMIN)
  @ApiOperation({ summary: 'Install connector' })
  async installConnector(
    @CurrentUser() user: any,
    @Body() dto: __decoratedTypes0.InstallConnectorDto,
  ) {
    return this.marketplaceService.installConnector(user.id, dto);
  }

  @Delete('installations/:connectorId')
  @Roles(Role.ORG_ADMIN)
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Uninstall connector' })
  async uninstallConnector(
    @OrganizationScope() organizationId: string,
    @Param('connectorId') connectorId: string,
    @CurrentUser() user: any,
  ) {
    await this.marketplaceService.uninstallConnector(organizationId, connectorId, user.id);
  }

  @Get('installations')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER, Role.VIEWER)
  @ApiOperation({ summary: 'List installations' })
  async findInstallations(
    @OrganizationScope() organizationId: string,
    @Query('connectorId') connectorId?: string,
    @Query('status') status?: InstallationStatus,
    @Query('page') page = 1,
    @Query('limit') limit = 20,
  ) {
    return this.marketplaceService.findInstallations(organizationId, {
      connectorId,
      status: status as any,
      page: Number(page),
      limit: Number(limit),
    });
  }

  @Get('installations/:id')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER, Role.VIEWER)
  @ApiOperation({ summary: 'Get installation details' })
  async getInstallation(
    @OrganizationScope() organizationId: string,
    @Param('id') id: string,
  ) {
    return this.marketplaceService.getInstallation(organizationId, id);
  }

  @Patch('installations/:id')
  @Roles(Role.ORG_ADMIN)
  @ApiOperation({ summary: 'Update installation configuration' })
  async updateInstallationConfig(
    @OrganizationScope() organizationId: string,
    @Param('id') id: string,
    @Body() config: Record<string, any>,
  ) {
    return this.marketplaceService.updateInstallationConfig(organizationId, id, config);
  }

  @Post('installations/:id/sync')
  @Roles(Role.ORG_ADMIN)
  @ApiOperation({ summary: 'Trigger sync' })
  async triggerSync(
    @OrganizationScope() organizationId: string,
    @Param('id') id: string,
    @Body() body: { direction?: SyncDirection },
  ) {
    return this.marketplaceService.triggerSync(organizationId, id, body.direction);
  }

  @Get('installations/:id/sync-logs')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER, Role.VIEWER)
  @ApiOperation({ summary: 'Get sync logs' })
  async getSyncLogs(
    @OrganizationScope() organizationId: string,
    @Param('id') installationId: string,
    @Query('direction') direction?: SyncDirection,
    @Query('status') status?: string,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
    @Query('page') page = 1,
    @Query('limit') limit = 20,
  ) {
    return this.marketplaceService.getSyncLogs(organizationId, installationId, {
      direction: direction as any,
      status,
      startDate: startDate ? new Date(startDate) : undefined,
      endDate: endDate ? new Date(endDate) : undefined,
      page: Number(page),
      limit: Number(limit),
    });
  }

  // ==================== REVIEWS ====================

  @Post('reviews')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER)
  @ApiOperation({ summary: 'Create review' })
  async createReview(
    @CurrentUser() user: any,
    @Body() dto: __decoratedTypes0.CreateReviewDto,
  ) {
    return this.marketplaceService.createReview(user.id, dto);
  }

  @Get('connectors/:id/reviews')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER, Role.VIEWER)
  @ApiOperation({ summary: 'Get connector reviews' })
  async getReviews(
    @Param('id') connectorId: string,
    @Query('page') page = 1,
    @Query('limit') limit = 20,
  ) {
    return this.marketplaceService.getReviews(connectorId, Number(page), Number(limit));
  }

  // ==================== CATEGORIES ====================

  @Post('categories')
  @Roles(Role.PLATFORM_ADMIN)
  @ApiOperation({ summary: 'Create category' })
  async createCategory(@Body() dto: __decoratedTypes0.CreateCategoryDto) {
    return this.marketplaceService.createCategory(dto);
  }

  @Get('categories')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER, Role.PLATFORM_ADMIN, Role.VIEWER)
  @ApiOperation({ summary: 'List categories' })
  async getCategories() {
    return this.marketplaceService.getCategories();
  }

  // ==================== TEMPLATES ====================

  @Post('templates')
  @Roles(Role.ORG_ADMIN, Role.PLATFORM_ADMIN)
  @ApiOperation({ summary: 'Create connector template' })
  async createTemplate(@Body() dto: __decoratedTypes0.CreateTemplateDto) {
    return this.marketplaceService.createTemplate(dto);
  }

  @Get('connectors/:id/templates')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER, Role.VIEWER)
  @ApiOperation({ summary: 'Get connector templates' })
  async getTemplates(@Param('id') connectorId: string) {
    return this.marketplaceService.getTemplates(connectorId);
  }

  // ==================== INTEGRATION FLOWS ====================

  @Post('flows')
  @Roles(Role.ORG_ADMIN)
  @ApiOperation({ summary: 'Create integration flow' })
  async createFlow(
    @CurrentUser() user: any,
    @Body() dto: __decoratedTypes0.CreateFlowDto,
  ) {
    return this.marketplaceService.createFlow(user.id, dto);
  }

  @Get('flows')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER, Role.VIEWER)
  @ApiOperation({ summary: 'List integration flows' })
  async findFlows(
    @OrganizationScope() organizationId: string,
    @Query('status') status?: string,
    @Query('page') page = 1,
    @Query('limit') limit = 20,
  ) {
    return this.marketplaceService.findFlows(organizationId, {
      status,
      page: Number(page),
      limit: Number(limit),
    });
  }

  @Get('flows/:id')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER, Role.VIEWER)
  @ApiOperation({ summary: 'Get flow details' })
  async getFlow(
    @OrganizationScope() organizationId: string,
    @Param('id') id: string,
  ) {
    return this.marketplaceService.getFlow(organizationId, id);
  }

  @Post('flows/:id/execute')
  @Roles(Role.ORG_ADMIN)
  @ApiOperation({ summary: 'Execute flow' })
  async executeFlow(
    @OrganizationScope() organizationId: string,
    @Param('id') id: string,
    @Body() body: { input?: Record<string, any> },
  ) {
    return this.marketplaceService.executeFlow(organizationId, id, body.input);
  }
}