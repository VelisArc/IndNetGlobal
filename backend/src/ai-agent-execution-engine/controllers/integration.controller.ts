import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
  Query,
  ParseUUIDPipe,
  UseGuards,
  DefaultValuePipe,
  ParseIntPipe,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { Roles } from '../../auth/decorators/roles.decorator';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../../auth/guards/roles.guard';
import { OrgScopeGuard } from '../../guards/org-scope.guard';
import { OrganizationContext } from '../../iam/decorators/organization-context.decorator';

import { IntegrationManager } from '../services/integration-manager.service';

@ApiTags('AI Execution Integration Manager')
@ApiBearerAuth()
@Controller('api/v1/execution-integrations')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class ExecutionIntegrationController {
  constructor(
    private readonly integrationManager: IntegrationManager,
  ) {}

  // ============================================================================
  // CONNECTOR MANAGEMENT ENDPOINTS
  // ============================================================================

  @Get('connectors')
  @Roles('admin', 'owner', 'developer', 'viewer')
  @ApiOperation({ summary: 'List all available connectors' })
  @ApiQuery({ name: 'type', required: false })
  @ApiQuery({ name: 'status', required: false })
  async listConnectors(
    @Query('type') type?: string,
    @Query('status') status?: string,
  ) {
    return this.integrationManager.listConnectors(type, status);
  }

  @Get('connectors/:id')
  @Roles('admin', 'owner', 'developer', 'viewer')
  @ApiOperation({ summary: 'Get connector details' })
  @ApiResponse({ status: 200, description: 'Connector found' })
  async getConnector(
    @Param('id') connectorId: string,
  ) {
    return this.integrationManager.getConnector(connectorId);
  }

  // ============================================================================
  // INTEGRATION ENDPOINTS
  // ============================================================================

  @Post('integrations')
  @Roles('admin', 'owner', 'developer', 'operator')
  @ApiOperation({ summary: 'Create a new integration' })
  @ApiResponse({ status: 201, description: 'Integration created' })
  async createIntegration(
    @Body() body: {
      name: string;
      connectorType: string;
      config: Record<string, any>;
      webhookUrl?: string;
      eventTypes?: string[];
    },
    @OrganizationContext() organizationId: string,
  ) {
    return this.integrationManager.createIntegration(
      organizationId,
      body.name,
      body.connectorType,
      body.config,
      body.webhookUrl,
      body.eventTypes,
    );
  }

  @Get('integrations')
  @Roles('admin', 'owner', 'developer', 'viewer')
  @ApiOperation({ summary: 'List all integrations' })
  @ApiQuery({ name: 'type', required: false })
  @ApiQuery({ name: 'status', required: false })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  async listIntegrations(
    @OrganizationContext() organizationId: string,
    @Query('type') type?: string,
    @Query('status') status?: string,
    @Query('page', new DefaultValuePipe(1), ParseIntPipe) page = 1,
    @Query('limit', new DefaultValuePipe(50), ParseIntPipe) limit = 50,
  ) {
    return this.integrationManager.listIntegrations(
      organizationId,
      type,
      status,
      page,
      limit,
    );
  }

  @Get('integrations/:id')
  @Roles('admin', 'owner', 'developer', 'viewer')
  @ApiOperation({ summary: 'Get integration details' })
  @ApiResponse({ status: 200, description: 'Integration found' })
  async getIntegration(
    @Param('id', ParseUUIDPipe) integrationId: string,
    @OrganizationContext() organizationId: string,
  ) {
    return this.integrationManager.getIntegration(integrationId, organizationId);
  }

  @Put('integrations/:id')
  @Roles('admin', 'owner', 'developer', 'operator')
  @ApiOperation({ summary: 'Update integration configuration' })
  @ApiResponse({ status: 200, description: 'Integration updated' })
  async updateIntegration(
    @Param('id', ParseUUIDPipe) integrationId: string,
    @Body() body: Partial<{
      name: string;
      config: Record<string, any>;
      status: string;
      webhookUrl: string;
      eventTypes: string[];
    }>,
    @OrganizationContext() organizationId: string,
  ) {
    return this.integrationManager.updateIntegration(
      integrationId,
      organizationId,
      body as any,
    );
  }

  @Delete('integrations/:id')
  @Roles('admin', 'owner', 'developer', 'operator')
  @HttpCode(204)
  @ApiOperation({ summary: 'Delete an integration' })
  async deleteIntegration(
    @Param('id', ParseUUIDPipe) integrationId: string,
    @OrganizationContext() organizationId: string,
  ) {
    await this.integrationManager.deleteIntegration(integrationId, organizationId);
  }

  // ============================================================================
  // INTEGRATION TEST ENDPOINTS
  // ============================================================================

  @Post('integrations/:id/test')
  @Roles('admin', 'owner', 'developer')
  @ApiOperation({ summary: 'Test integration connection' })
  @ApiResponse({ status: 200, description: 'Test result' })
  async testIntegration(
    @Param('id', ParseUUIDPipe) integrationId: string,
    @OrganizationContext() organizationId: string,
  ) {
    return this.integrationManager.testIntegration(integrationId, organizationId);
  }

  // ============================================================================
  // WEBHOOK ENDPOINTS
  // ============================================================================

  @Post('webhooks/:integrationId/trigger')
  @Roles('admin', 'owner', 'developer')
  @ApiOperation({ summary: 'Trigger a webhook event' })
  @ApiResponse({ status: 200, description: 'Event triggered' })
  async triggerWebhook(
    @Param('integrationId', ParseUUIDPipe) integrationId: string,
    @Body() body: {
      eventType: string;
      payload: Record<string, any>;
      timestamp?: string;
    },
    @OrganizationContext() organizationId: string,
  ) {
    return this.integrationManager.triggerWebhook(
      integrationId,
      organizationId,
      body.eventType,
      body.payload,
      body.timestamp ? new Date(body.timestamp) : new Date(),
    );
  }

  @Get('webhooks')
  @Roles('admin', 'owner', 'developer', 'viewer')
  @ApiOperation({ summary: 'List registered webhooks' })
  async listWebhooks(
    @OrganizationContext() organizationId: string,
  ) {
    return this.integrationManager.listWebhooks(organizationId);
  }

  // ============================================================================
  // DATA SYNC ENDPOINTS
  // ============================================================================

  @Post('sync/:integrationId')
  @Roles('admin', 'owner', 'developer', 'operator')
  @ApiOperation({ summary: 'Trigger data synchronization' })
  @ApiResponse({ status: 200, description: 'Sync initiated' })
  async triggerSync(
    @Param('integrationId', ParseUUIDPipe) integrationId: string,
    @Body() body: {
      resourceType: string;
      resourceId?: string;
      options?: {
        incremental?: boolean;
        full?: boolean;
        since?: string;
      };
    },
    @OrganizationContext() organizationId: string,
  ) {
    return this.integrationManager.triggerSync(
      integrationId,
      organizationId,
      body.resourceType,
      body.resourceId,
      body.options,
    );
  }

  // ============================================================================
  // INTEGRATION METRICS ENDPOINTS
  // ============================================================================

  @Get('metrics')
  @Roles('admin', 'owner', 'developer', 'viewer')
  @ApiOperation({ summary: 'Get integration metrics' })
  @ApiQuery({ name: 'period', required: false, enum: ['24h', '7d', '30d', 'all'] })
  @ApiQuery({ name: 'integrationType', required: false })
  async getMetrics(
    @Query('period', new DefaultValuePipe('7d')) period: '24h' | '7d' | '30d' | 'all',
    @OrganizationContext() organizationId: string,
    @Query('integrationType') integrationType?: string,
  ) {
    return this.integrationManager.getMetrics(organizationId, period, integrationType);
  }

  @Get('metrics/alerts')
  @Roles('admin', 'owner', 'developer', 'viewer')
  @ApiOperation({ summary: 'Get integration alerts' })
  @ApiQuery({ name: 'severity', required: false, enum: ['low', 'medium', 'high', 'critical'] })
  async getAlerts(
    @OrganizationContext() organizationId: string,
    @Query('severity') severity?: 'low' | 'medium' | 'high' | 'critical',
  ) {
    return this.integrationManager.getAlerts(organizationId, severity);
  }

  // ============================================================================
  // CONNECTION POOL ENDPOINTS
  // ============================================================================

  @Get('connections')
  @Roles('admin', 'owner', 'developer', 'viewer')
  @ApiOperation({ summary: 'Get active connections' })
  @ApiQuery({ name: 'integrationType', required: false })
  async getActiveConnections(
    @OrganizationContext() organizationId: string,
    @Query('integrationType') integrationType?: string,
  ) {
    return this.integrationManager.getActiveConnections(organizationId, integrationType);
  }

  @Post('connections/purge')
  @Roles('admin', 'owner', 'developer', 'operator')
  @ApiOperation({ summary: 'Purge stale connections' })
  @ApiResponse({ status: 200, description: 'Connections purged' })
  async purgeStaleConnections(
    @Body() body: { olderThanMinutes?: number } = {},
    @OrganizationContext() organizationId: string,
  ) {
    return this.integrationManager.purgeStaleConnections(
      organizationId,
      body.olderThanMinutes || 60,
    );
  }

  // ============================================================================
  // BATCH OPERATIONS ENDPOINTS
  // ============================================================================

  @Post('batch/sync')
  @Roles('admin', 'owner', 'developer', 'operator')
  @ApiOperation({ summary: 'Batch synchronize multiple integrations' })
  @ApiResponse({ status: 200, description: 'Batch sync initiated' })
  async batchSync(
    @Body() body: {
      integrationIds: string[];
      resourceType: string;
      options?: {
        incremental?: boolean;
        full?: boolean;
      };
    },
    @OrganizationContext() organizationId: string,
  ) {
    return this.integrationManager.batchSync(
      organizationId,
      body.integrationIds,
      body.resourceType,
      body.options,
    );
  }

  // ============================================================================
  // EXPORT/IMPORT ENDPOINTS
  // ============================================================================

  @Get('export/config')
  @Roles('admin', 'owner', 'developer')
  @ApiOperation({ summary: 'Export integration configuration' })
  async exportConfig(
    @OrganizationContext() organizationId: string,
  ) {
    return this.integrationManager.exportConfiguration(organizationId);
  }

  @Post('import/config')
  @Roles('admin', 'owner')
  @ApiOperation({ summary: 'Import integration configuration' })
  @ApiResponse({ status: 201, description: 'Configuration imported' })
  async importConfig(
    @Body() body: {
      config: Record<string, any>;
      overwrite?: boolean;
    },
    @OrganizationContext() organizationId: string,
  ) {
    return this.integrationManager.importConfiguration(
      organizationId,
      body.config,
      body.overwrite || false,
    );
  }
}