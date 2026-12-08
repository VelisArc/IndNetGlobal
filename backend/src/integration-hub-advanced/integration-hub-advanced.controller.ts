import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
  Query,
  Request,
  HttpCode,
  HttpStatus,
  UseGuards,
} from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiBearerAuth,
  ApiQuery,
} from '@nestjs/swagger';

import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { OrgScopeGuard } from '../guards/org-scope.guard';
import { IntegrationHubAdvancedService } from './integration-hub-advanced.service';
import { Integration } from './entities/integration.entity';
import { WebhookEndpoint } from './entities/webhook-endpoint.entity';

function getTenantId(req: any): string {
  return req.user?.tenantId || req.user?.organization_id || req.user?.organizationId;
}

function getUserId(req: any): string {
  return req.user?.id || req.user?.sub;
}

@ApiTags('Integration Hub Advanced')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, OrgScopeGuard)
@Controller('api/v1/integration-hub')
export class IntegrationHubAdvancedController {
  constructor(private readonly service: IntegrationHubAdvancedService) {}

  // ==================== INTEGRATIONS ====================

  @Post('integrations')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Create a new integration' })
  @ApiResponse({ status: 201, type: Integration })
  async createIntegration(
    @Request() req: any,
    @Body() data: Partial<Integration> & { name: string; connectorId: string },
  ) {
    return this.service.createIntegration(getTenantId(req), getUserId(req), data);
  }

  @Get('integrations')
  @ApiOperation({ summary: 'List integrations for the current tenant' })
  @ApiQuery({ name: 'connectorId', required: false, type: String })
  @ApiQuery({ name: 'status', required: false, type: String })
  @ApiQuery({ name: 'search', required: false, type: String })
  async getIntegrations(
    @Request() req: any,
    @Query('connectorId') connectorId?: string,
    @Query('status') status?: string,
    @Query('search') search?: string,
  ) {
    return this.service.getIntegrations(getTenantId(req), {
      connectorId,
      status,
      search,
    });
  }

  @Get('integrations/:integrationId')
  @ApiOperation({ summary: 'Get an integration by id' })
  @ApiResponse({ status: 200, type: Integration })
  async getIntegration(@Request() req: any, @Param('integrationId') integrationId: string) {
    return this.service.getIntegration(getTenantId(req), integrationId);
  }

  @Put('integrations/:integrationId')
  @ApiOperation({ summary: 'Update an integration' })
  @ApiResponse({ status: 200, type: Integration })
  async updateIntegration(
    @Request() req: any,
    @Param('integrationId') integrationId: string,
    @Body() data: Partial<Integration>,
  ) {
    return this.service.updateIntegration(
      getTenantId(req),
      integrationId,
      getUserId(req),
      data,
    );
  }

  @Delete('integrations/:integrationId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Deactivate an integration' })
  @ApiResponse({ status: 204 })
  async deleteIntegration(@Request() req: any, @Param('integrationId') integrationId: string) {
    await this.service.deleteIntegration(getTenantId(req), integrationId, getUserId(req));
  }

  // ==================== CONNECTORS ====================

  @Get('connectors')
  @ApiOperation({ summary: 'Browse available connectors' })
  async getConnectors(
    @Query('category') category?: string,
    @Query('subCategory') subCategory?: string,
    @Query('search') search?: string,
  ) {
    return this.service.listConnectors({ category, subCategory, search });
  }

  @Get('connectors/categories')
  @ApiOperation({ summary: 'List connector categories' })
  async getConnectorCategories() {
    return this.service.getConnectorCategories();
  }

  @Get('connectors/:connectorId')
  @ApiOperation({ summary: 'Get a connector by id' })
  async getConnector(@Param('connectorId') connectorId: string) {
    return this.service.getConnector(connectorId);
  }

  @Get('connectors/:connectorId/health')
  @ApiOperation({ summary: 'Run health checks for a connector' })
  async checkConnectorHealth(@Param('connectorId') connectorId: string) {
    return this.service.checkConnectorHealth(connectorId);
  }

  // ==================== CONNECTIONS ====================

  @Post('connections')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Create a connection for a connector' })
  async createConnection(
    @Request() req: any,
    @Body()
    data: {
      connectorId: string;
      name: string;
      credentials: Record<string, any>;
      configuration?: Record<string, any>;
    },
  ) {
    return this.service.createConnection(getTenantId(req), getUserId(req), data);
  }

  @Get('connections')
  @ApiOperation({ summary: 'List connections for the current tenant' })
  async getConnections(
    @Request() req: any,
    @Query('connectorId') connectorId?: string,
    @Query('status') status?: string,
  ) {
    return this.service.getConnections(getTenantId(req), { connectorId, status });
  }

  @Post('connections/:connectionId/test')
  @ApiOperation({ summary: 'Test an existing connection' })
  async testConnection(@Param('connectionId') connectionId: string) {
    return this.service.testConnection(connectionId);
  }

  // ==================== SYNC ====================

  @Post('integrations/:integrationId/sync')
  @ApiOperation({ summary: 'Trigger a synchronization run' })
  async triggerSync(
    @Request() req: any,
    @Param('integrationId') integrationId: string,
    @Query('type') type: 'full' | 'incremental' | 'realtime' | 'manual' = 'manual',
  ) {
    return this.service.triggerSync(getTenantId(req), getUserId(req), integrationId, type);
  }

  @Get('sync-jobs')
  @ApiOperation({ summary: 'List synchronization jobs' })
  async getSyncJobs(
    @Request() req: any,
    @Query('integrationId') integrationId?: string,
  ) {
    return this.service.getSyncJobs(getTenantId(req), integrationId);
  }

  @Get('sync-jobs/stats')
  @ApiOperation({ summary: 'Aggregated synchronization statistics' })
  async getSyncStats(@Request() req: any) {
    return this.service.getSyncStats(getTenantId(req));
  }

  @Get('health/summary')
  @ApiOperation({ summary: 'Connector health summary' })
  async getHealthSummary() {
    return this.service.getConnectorHealthSummary();
  }

  // ==================== DATA MAPPINGS ====================

  @Post('integrations/:integrationId/mappings')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Create a data mapping for an integration' })
  async createDataMapping(
    @Request() req: any,
    @Param('integrationId') integrationId: string,
    @Body()
    data: {
      sourceEntity: string;
      targetEntity: string;
      fieldMappings: Record<string, any>;
      transformations?: any;
    },
  ) {
    return this.service.createDataMapping(getTenantId(req), integrationId, data);
  }

  @Get('integrations/:integrationId/mappings')
  @ApiOperation({ summary: 'List data mappings for an integration' })
  async getDataMappings(@Request() req: any, @Param('integrationId') integrationId: string) {
    return this.service.getDataMappings(getTenantId(req), integrationId);
  }

  @Post('integrations/:integrationId/mappings/:mappingId/preview')
  @ApiOperation({ summary: 'Preview a transformation with sample data' })
  async previewTransformation(
    @Request() req: any,
    @Param('integrationId') integrationId: string,
    @Param('mappingId') mappingId: string,
    @Body() body: { sourceData: Record<string, any> },
  ) {
    return this.service.previewTransformation(
      getTenantId(req),
      integrationId,
      mappingId,
      body.sourceData || {},
    );
  }

  // ==================== WEBHOOKS ====================

  @Post('webhooks')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Register a webhook endpoint' })
  @ApiResponse({ status: 201, type: WebhookEndpoint })
  async registerWebhook(@Request() req: any, @Body() data: Partial<WebhookEndpoint>) {
    return this.service.registerWebhook(getTenantId(req), data);
  }

  @Get('webhooks')
  @ApiOperation({ summary: 'List webhook endpoints' })
  async getWebhooks(@Request() req: any) {
    return this.service.getWebhooks(getTenantId(req));
  }

  @Get('webhooks/stats')
  @ApiOperation({ summary: 'Webhook delivery statistics' })
  async getWebhookStats(@Request() req: any) {
    return this.service.getWebhookDeliveryStats(getTenantId(req));
  }

  // ==================== MARKETPLACE ====================

  @Get('marketplace/listings')
  @ApiOperation({ summary: 'Browse marketplace listings' })
  async getMarketplaceListings(
    @Query('category') category?: string,
    @Query('search') search?: string,
  ) {
    return this.service.getMarketplaceListings({ category, search });
  }

  @Post('marketplace/listings/:listingId/install')
  @ApiOperation({ summary: 'Install a marketplace listing' })
  async installListing(@Request() req: any, @Param('listingId') listingId: string) {
    return this.service.installMarketplaceListing(
      getTenantId(req),
      listingId,
      getUserId(req),
    );
  }

  // ==================== DASHBOARD ====================

  @Get('dashboard')
  @ApiOperation({ summary: 'Aggregated integration hub dashboard' })
  async getDashboard(@Request() req: any) {
    return this.service.getDashboard(getTenantId(req));
  }

  // ==================== RATE LIMITS ====================

  @Get('rate-limits/stats')
  @ApiOperation({ summary: 'Rate limiting statistics' })
  async getRateLimitStats() {
    return this.service.getRateLimitStats();
  }
}