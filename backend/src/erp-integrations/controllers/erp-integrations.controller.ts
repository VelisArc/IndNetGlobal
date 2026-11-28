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
import { ApiTags, ApiOperation, ApiBearerAuth, ApiParam, ApiQuery } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { OrgScopeGuard } from '../../guards/org-scope.guard';
import { RolesGuard } from '../../auth/guards/roles.guard';
import { Roles } from '../../auth/decorators/roles.decorator';
import { CurrentUser } from '../../auth/decorators/current-user.decorator';
import { User } from '../../iam/entities/user.entity';
import { ErpIntegrationsService } from '../services/erp-integrations.service';
import { ErpConnectorService } from '../services/erp-connector.service';
import { ErpSyncService } from '../services/erp-sync.service';
import { ErpMappingService } from '../services/erp-mapping.service';
import { ErpWebhookService } from '../services/erp-webhook.service';
import { ErpIntegration, ErpType, ErpIntegrationStatus } from '../entities/erp-integration.entity';
import { ErpConnection, ConnectionStatus } from '../entities/erp-connection.entity';
import { ErpSyncJob, SyncJobStatus, SyncDirection, SyncEntityType } from '../entities/erp-sync-job.entity';
import { ErpMapping, MappingType, MappingDirection } from '../entities/erp-mapping.entity';
import { ErpWebhook, WebhookEventType, WebhookStatus } from '../entities/erp-webhook.entity';

interface Actor {
  id: string;
  organization_id: string;
  role: string;
}

@ApiTags('erp-integrations')
@ApiBearerAuth()
@Controller('api/v1/private/erp-integrations')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class ErpIntegrationsController {
  constructor(
    private readonly integrationsService: ErpIntegrationsService,
    private readonly connector: ErpConnectorService,
    private readonly syncService: ErpSyncService,
    private readonly mappingService: ErpMappingService,
    private readonly webhookService: ErpWebhookService,
  ) {}

  private getActor(user: User): Actor {
    return {
      id: user.id,
      organization_id: user.organization_id,
      role: user.role,
    };
  }

  // ============ INTEGRATIONS ============

  @Post('integrations')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'integration_manager')
  @ApiOperation({ summary: 'Create ERP integration' })
  async createIntegration(@CurrentUser() user: User, @Body() body: any) {
    const integration = await this.integrationsService.createIntegration({
      ...body,
      organizationId: this.getActor(user).organization_id,
      createdById: user.id,
    });
    return { integration };
  }

  @Get('integrations')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'integration_manager', 'integration_viewer')
  @ApiOperation({ summary: 'List ERP integrations' })
  @ApiQuery({ name: 'erpType', required: false, enum: ErpType })
  @ApiQuery({ name: 'status', required: false, enum: ErpIntegrationStatus })
  async listIntegrations(
    @CurrentUser() user: User,
    @Query('erpType') erpType?: ErpType,
    @Query('status') status?: ErpIntegrationStatus,
  ) {
    const integrations = await this.integrationsService.getIntegrations(this.getActor(user).organization_id, { erpType, status });
    return { integrations };
  }

  @Get('integrations/:id')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'integration_manager', 'integration_viewer')
  @ApiOperation({ summary: 'Get integration details' })
  @ApiParam({ name: 'id', description: 'Integration ID' })
  async getIntegration(@CurrentUser() user: User, @Param('id') id: string) {
    const integration = await this.integrationsService.getIntegration(id);
    if (!integration || integration.organization_id !== this.getActor(user).organization_id) {
      return { integration: null };
    }
    return { integration };
  }

  @Put('integrations/:id')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'integration_manager')
  @ApiOperation({ summary: 'Update integration' })
  @ApiParam({ name: 'id', description: 'Integration ID' })
  async updateIntegration(@CurrentUser() user: User, @Param('id') id: string, @Body() body: any) {
    const integration = await this.integrationsService.updateIntegration(id, body);
    return { integration };
  }

  @Delete('integrations/:id')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin')
  @ApiOperation({ summary: 'Delete integration' })
  @ApiParam({ name: 'id', description: 'Integration ID' })
  @HttpCode(HttpStatus.OK)
  async deleteIntegration(@CurrentUser() user: User, @Param('id') id: string) {
    await this.integrationsService.deleteIntegration(id);
    return { success: true };
  }

  @Post('integrations/:id/test')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'integration_manager')
  @ApiOperation({ summary: 'Test integration connection' })
  @ApiParam({ name: 'id', description: 'Integration ID' })
  async testIntegration(@CurrentUser() user: User, @Param('id') id: string) {
    const result = await this.integrationsService.testConnection(id);
    return { healthCheck: result };
  }

  @Post('integrations/:id/enable')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'integration_manager')
  @ApiOperation({ summary: 'Enable integration' })
  @ApiParam({ name: 'id', description: 'Integration ID' })
  async enableIntegration(@CurrentUser() user: User, @Param('id') id: string) {
    const integration = await this.integrationsService.enableIntegration(id);
    return { integration };
  }

  @Post('integrations/:id/disable')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'integration_manager')
  @ApiOperation({ summary: 'Disable integration' })
  @ApiParam({ name: 'id', description: 'Integration ID' })
  async disableIntegration(@CurrentUser() user: User, @Param('id') id: string) {
    const integration = await this.integrationsService.disableIntegration(id);
    return { integration };
  }

  @Get('integrations/analytics')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'integration_manager')
  @ApiOperation({ summary: 'Get integration analytics' })
  @ApiQuery({ name: 'dateFrom', required: false })
  @ApiQuery({ name: 'dateTo', required: false })
  async getIntegrationAnalytics(
    @CurrentUser() user: User,
    @Query('dateFrom') dateFrom?: string,
    @Query('dateTo') dateTo?: string,
  ) {
    const analytics = await this.integrationsService.getIntegrationAnalytics(
      this.getActor(user).organization_id,
      dateFrom ? new Date(dateFrom) : new Date(Date.now() - 30 * 24 * 60 * 60 * 1000),
      dateTo ? new Date(dateTo) : new Date(),
    );
    return { analytics };
  }

  // ============ CONNECTIONS ============

  @Post('integrations/:integrationId/connections')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'integration_manager')
  @ApiOperation({ summary: 'Create ERP connection' })
  @ApiParam({ name: 'integrationId', description: 'Integration ID' })
  async createConnection(
    @CurrentUser() user: User,
    @Param('integrationId') integrationId: string,
    @Body() body: any,
  ) {
    const connection = await this.integrationsService.createConnection(integrationId, {
      ...body,
      organization_id: this.getActor(user).organization_id,
    });
    return { connection };
  }

  @Get('integrations/:integrationId/connections')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'integration_manager', 'integration_viewer')
  @ApiOperation({ summary: 'List ERP connections' })
  @ApiParam({ name: 'integrationId', description: 'Integration ID' })
  async listConnections(@CurrentUser() user: User, @Param('integrationId') integrationId: string) {
    const connections = await this.integrationsService.getConnections(integrationId);
    return { connections };
  }

  @Post('connections/:id/test')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'integration_manager')
  @ApiOperation({ summary: 'Test connection' })
  @ApiParam({ name: 'id', description: 'Connection ID' })
  async testConnection(@CurrentUser() user: User, @Param('id') id: string) {
    const result = await this.integrationsService.testConnectionById(id);
    return { result };
  }

  // ============ SYNC JOBS ============

  @Post('sync-jobs')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'integration_manager')
  @ApiOperation({ summary: 'Create sync job' })
  async createSyncJob(@CurrentUser() user: User, @Body() body: any) {
    const job = await this.integrationsService.createSyncJob({
      ...body,
      organizationId: this.getActor(user).organization_id,
    });
    return { job };
  }

  @Get('sync-jobs')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'integration_manager', 'integration_viewer')
  @ApiOperation({ summary: 'List sync jobs' })
  @ApiQuery({ name: 'integrationId', required: false })
  @ApiQuery({ name: 'status', required: false, enum: SyncJobStatus })
  @ApiQuery({ name: 'entityType', required: false, enum: SyncEntityType })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  async listSyncJobs(
    @CurrentUser() user: User,
    @Query('integrationId') integrationId?: string,
    @Query('status') status?: SyncJobStatus,
    @Query('entityType') entityType?: SyncEntityType,
    @Query('limit') limit?: number,
  ) {
    const jobs = await this.integrationsService.getSyncJobs(integrationId || '', { status, entityType, limit });
    return { jobs };
  }

  @Get('sync-jobs/:id')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'integration_manager', 'integration_viewer')
  @ApiOperation({ summary: 'Get sync job details' })
  @ApiParam({ name: 'id', description: 'Sync Job ID' })
  async getSyncJob(@CurrentUser() user: User, @Param('id') id: string) {
    const job = await this.integrationsService.getSyncJob(id);
    return { job };
  }

  @Post('sync-jobs/:id/execute')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'integration_manager')
  @ApiOperation({ summary: 'Execute sync job' })
  @ApiParam({ name: 'id', description: 'Sync Job ID' })
  async executeSyncJob(@CurrentUser() user: User, @Param('id') id: string) {
    const job = await this.syncService.executeSyncJob(id);
    return { job };
  }

  @Get('integrations/:integrationId/sync-status')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'integration_manager', 'integration_viewer')
  @ApiOperation({ summary: 'Get sync status for integration' })
  @ApiParam({ name: 'integrationId', description: 'Integration ID' })
  async getSyncStatus(@CurrentUser() user: User, @Param('integrationId') integrationId: string) {
    const status = await this.syncService.getSyncStatus(integrationId);
    return { status };
  }

  @Post('integrations/:integrationId/schedule-sync')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'integration_manager')
  @ApiOperation({ summary: 'Schedule recurring sync' })
  @ApiParam({ name: 'integrationId', description: 'Integration ID' })
  async scheduleSync(
    @CurrentUser() user: User,
    @Param('integrationId') integrationId: string,
    @Body() body: {
      entityType: SyncEntityType;
      direction: SyncDirection;
      cronExpression: string;
      isIncremental: boolean;
      entityFilter?: Record<string, any>;
    },
  ) {
    const job = await this.syncService.scheduleSync({ integrationId, ...body });
    return { job };
  }

  // ============ MAPPINGS ============

  @Post('integrations/:integrationId/mappings')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'integration_manager')
  @ApiOperation({ summary: 'Create field mapping' })
  @ApiParam({ name: 'integrationId', description: 'Integration ID' })
  async createMapping(
    @CurrentUser() user: User,
    @Param('integrationId') integrationId: string,
    @Body() body: any,
  ) {
    const mapping = await this.integrationsService.createMapping({
      ...body,
      integrationId,
      organizationId: this.getActor(user).organization_id,
    });
    return { mapping };
  }

  @Get('integrations/:integrationId/mappings')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'integration_manager', 'integration_viewer')
  @ApiOperation({ summary: 'List field mappings' })
  @ApiParam({ name: 'integrationId', description: 'Integration ID' })
  @ApiQuery({ name: 'entityType', required: false })
  async listMappings(
    @CurrentUser() user: User,
    @Param('integrationId') integrationId: string,
    @Query('entityType') entityType?: string,
  ) {
    const mappings = await this.integrationsService.getMappings(integrationId, entityType);
    return { mappings };
  }

  @Post('integrations/:integrationId/mappings/from-template')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'integration_manager')
  @ApiOperation({ summary: 'Create mappings from template' })
  @ApiParam({ name: 'integrationId', description: 'Integration ID' })
  async createMappingsFromTemplate(
    @CurrentUser() user: User,
    @Param('integrationId') integrationId: string,
    @Body() body: { templateName: string; customizations?: any[] },
  ) {
    const mappings = await this.mappingService.createMappingFromTemplate(
      integrationId,
      this.getActor(user).organization_id,
      body.templateName,
      body.customizations,
    );
    return { mappings };
  }

  @Get('integrations/:integrationId/mapping-templates')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'integration_manager', 'integration_viewer')
  @ApiOperation({ summary: 'Get available mapping templates' })
  @ApiParam({ name: 'integrationId', description: 'Integration ID' })
  async getMappingTemplates(@CurrentUser() user: User, @Param('integrationId') integrationId: string) {
    const integration = await this.integrationsService.getIntegration(integrationId);
    if (!integration) throw new Error('Integration not found');

    const templates = await this.mappingService.getAvailableTemplates(integration.erp_type);
    return { templates };
  }

  @Get('mapping-templates/:templateName')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'integration_manager', 'integration_viewer')
  @ApiOperation({ summary: 'Get mapping template details' })
  @ApiParam({ name: 'templateName', description: 'Template name' })
  async getMappingTemplate(@CurrentUser() user: User, @Param('templateName') templateName: string) {
    const template = await this.mappingService.getTemplate(templateName);
    return { template };
  }

  @Post('integrations/:integrationId/mappings/bulk')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'integration_manager')
  @ApiOperation({ summary: 'Bulk create mappings' })
  @ApiParam({ name: 'integrationId', description: 'Integration ID' })
  async bulkCreateMappings(
    @CurrentUser() user: User,
    @Param('integrationId') integrationId: string,
    @Body() body: { mappings: Partial<ErpMapping>[] },
  ) {
    const mappings = await this.mappingService.bulkCreateMappings(
      body.mappings.map(m => ({ ...m, integration_id: integrationId, organization_id: this.getActor(user).organization_id }))
    );
    return { mappings };
  }

  @Put('integrations/:integrationId/mappings/bulk')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'integration_manager')
  @ApiOperation({ summary: 'Bulk update mappings' })
  @ApiParam({ name: 'integrationId', description: 'Integration ID' })
  async bulkUpdateMappings(
    @CurrentUser() user: User,
    @Param('integrationId') integrationId: string,
    @Body() body: { updates: Array<{ id: string; data: Partial<ErpMapping> }> },
  ) {
    const mappings = await this.mappingService.bulkUpdateMappings(body.updates);
    return { mappings };
  }

  @Post('integrations/:integrationId/mappings/copy')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'integration_manager')
  @ApiOperation({ summary: 'Copy mappings from another integration' })
  @ApiParam({ name: 'integrationId', description: 'Target Integration ID' })
  async copyMappings(
    @CurrentUser() user: User,
    @Param('integrationId') targetIntegrationId: string,
    @Body() body: { sourceIntegrationId: string },
  ) {
    const count = await this.mappingService.copyMappings(body.sourceIntegrationId, targetIntegrationId);
    return { copied: count };
  }

  @Get('integrations/:integrationId/mappings/validate')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'integration_manager')
  @ApiOperation({ summary: 'Validate mappings' })
  @ApiParam({ name: 'integrationId', description: 'Integration ID' })
  @ApiQuery({ name: 'entityType', required: true })
  async validateMappings(
    @CurrentUser() user: User,
    @Param('integrationId') integrationId: string,
    @Query('entityType') entityType: string,
  ) {
    const validation = await this.mappingService.validateMappings(integrationId, entityType);
    return { validation };
  }

  @Get('integrations/:integrationId/mappings/documentation')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'integration_manager', 'integration_viewer')
  @ApiOperation({ summary: 'Generate mapping documentation' })
  @ApiParam({ name: 'integrationId', description: 'Integration ID' })
  async getMappingDocumentation(@CurrentUser() user: User, @Param('integrationId') integrationId: string) {
    const documentation = await this.mappingService.generateMappingDocumentation(integrationId);
    return { documentation };
  }

  @Get('integrations/:integrationId/mappings/export')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'integration_manager')
  @ApiOperation({ summary: 'Export mappings' })
  @ApiParam({ name: 'integrationId', description: 'Integration ID' })
  async exportMappings(@CurrentUser() user: User, @Param('integrationId') integrationId: string) {
    const data = await this.mappingService.exportMappings(integrationId);
    return { data };
  }

  @Post('integrations/:integrationId/mappings/import')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'integration_manager')
  @ApiOperation({ summary: 'Import mappings' })
  @ApiParam({ name: 'integrationId', description: 'Integration ID' })
  async importMappings(
    @CurrentUser() user: User,
    @Param('integrationId') integrationId: string,
    @Body() body: any,
  ) {
    const count = await this.mappingService.importMappings(integrationId, this.getActor(user).organization_id, body);
    return { imported: count };
  }

  @Get('integrations/:integrationId/mappings/stats')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'integration_manager', 'integration_viewer')
  @ApiOperation({ summary: 'Get mapping statistics' })
  @ApiParam({ name: 'integrationId', description: 'Integration ID' })
  async getMappingStats(@CurrentUser() user: User, @Param('integrationId') integrationId: string) {
    const stats = await this.mappingService.getMappingStats(integrationId);
    return { stats };
  }

  // ============ WEBHOOKS ============

  @Post('integrations/:integrationId/webhooks')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'integration_manager')
  @ApiOperation({ summary: 'Register webhook' })
  @ApiParam({ name: 'integrationId', description: 'Integration ID' })
  async registerWebhook(
    @CurrentUser() user: User,
    @Param('integrationId') integrationId: string,
    @Body() body: any,
  ) {
    const webhook = await this.webhookService.registerWebhook({
      ...body,
      integrationId,
      organizationId: this.getActor(user).organization_id,
    });
    return { webhook };
  }

  @Get('integrations/:integrationId/webhooks')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'integration_manager', 'integration_viewer')
  @ApiOperation({ summary: 'List webhooks' })
  @ApiParam({ name: 'integrationId', description: 'Integration ID' })
  @ApiQuery({ name: 'eventType', required: false, enum: WebhookEventType })
  @ApiQuery({ name: 'status', required: false, enum: WebhookStatus })
  @ApiQuery({ name: 'isActive', required: false, type: Boolean })
  async listWebhooks(
    @CurrentUser() user: User,
    @Param('integrationId') integrationId: string,
    @Query('eventType') eventType?: WebhookEventType,
    @Query('status') status?: WebhookStatus,
    @Query('isActive') isActive?: boolean,
  ) {
    const webhooks = await this.webhookService.getWebhooks(integrationId, { eventType, status, isActive });
    return { webhooks };
  }

  @Get('webhooks/:id')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'integration_manager', 'integration_viewer')
  @ApiOperation({ summary: 'Get webhook details' })
  @ApiParam({ name: 'id', description: 'Webhook ID' })
  async getWebhook(@CurrentUser() user: User, @Param('id') id: string) {
    const webhook = await this.webhookService.getWebhook(id);
    return { webhook };
  }

  @Put('webhooks/:id')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'integration_manager')
  @ApiOperation({ summary: 'Update webhook' })
  @ApiParam({ name: 'id', description: 'Webhook ID' })
  async updateWebhook(@CurrentUser() user: User, @Param('id') id: string, @Body() body: any) {
    const webhook = await this.webhookService.updateWebhook(id, body);
    return { webhook };
  }

  @Delete('webhooks/:id')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin')
  @ApiOperation({ summary: 'Delete webhook' })
  @ApiParam({ name: 'id', description: 'Webhook ID' })
  @HttpCode(HttpStatus.OK)
  async deleteWebhook(@CurrentUser() user: User, @Param('id') id: string) {
    await this.webhookService.deleteWebhook(id);
    return { success: true };
  }

  @Post('webhooks/:id/verify')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'integration_manager')
  @ApiOperation({ summary: 'Verify webhook' })
  @ApiParam({ name: 'id', description: 'Webhook ID' })
  async verifyWebhook(@CurrentUser() user: User, @Param('id') id: string) {
    const result = await this.webhookService.verifyWebhook(id);
    return { result };
  }

  @Post('webhooks/:id/test')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'integration_manager')
  @ApiOperation({ summary: 'Test webhook delivery' })
  @ApiParam({ name: 'id', description: 'Webhook ID' })
  async testWebhook(@CurrentUser() user: User, @Param('id') id: string, @Body() body: { payload?: any }) {
    const result = await this.webhookService.testWebhook(id, body.payload);
    return { result };
  }

  @Post('webhooks/:id/pause')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'integration_manager')
  @ApiOperation({ summary: 'Pause webhook' })
  @ApiParam({ name: 'id', description: 'Webhook ID' })
  async pauseWebhook(@CurrentUser() user: User, @Param('id') id: string) {
    const webhook = await this.webhookService.pauseWebhook(id);
    return { webhook };
  }

  @Post('webhooks/:id/resume')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'integration_manager')
  @ApiOperation({ summary: 'Resume webhook' })
  @ApiParam({ name: 'id', description: 'Webhook ID' })
  async resumeWebhook(@CurrentUser() user: User, @Param('id') id: string) {
    const webhook = await this.webhookService.resumeWebhook(id);
    return { webhook };
  }

  @Get('integrations/:integrationId/webhooks/stats')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'integration_manager', 'integration_viewer')
  @ApiOperation({ summary: 'Get webhook statistics' })
  @ApiParam({ name: 'integrationId', description: 'Integration ID' })
  async getWebhookStats(@CurrentUser() user: User, @Param('integrationId') integrationId: string) {
    const stats = await this.webhookService.getWebhookStats(integrationId);
    return { stats };
  }

  @Post('integrations/:integrationId/webhooks/retry-failed')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'integration_manager')
  @ApiOperation({ summary: 'Retry failed webhook deliveries' })
  @ApiParam({ name: 'integrationId', description: 'Integration ID' })
  async retryFailedWebhooks(@CurrentUser() user: User, @Param('integrationId') integrationId: string) {
    const count = await this.webhookService.retryFailedDeliveries(integrationId);
    return { retried: count };
  }

  // ============ ERP CONNECTOR (Direct API calls) ============

  @Post('integrations/:integrationId/connector/products')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'integration_manager')
  @ApiOperation({ summary: 'Get products from ERP' })
  @ApiParam({ name: 'integrationId', description: 'Integration ID' })
  async getErpProducts(
    @CurrentUser() user: User,
    @Param('integrationId') integrationId: string,
    @Body() body: { page?: number; limit?: number; filter?: Record<string, any> },
  ) {
    const integration = await this.integrationsService.getIntegration(integrationId);
    if (!integration) throw new Error('Integration not found');

    const result = await this.connector.getProducts(integration, body);
    return { result };
  }

  @Post('integrations/:integrationId/connector/customers')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'integration_manager')
  @ApiOperation({ summary: 'Get customers from ERP' })
  @ApiParam({ name: 'integrationId', description: 'Integration ID' })
  async getErpCustomers(
    @CurrentUser() user: User,
    @Param('integrationId') integrationId: string,
    @Body() body: { page?: number; limit?: number; filter?: Record<string, any> },
  ) {
    const integration = await this.integrationsService.getIntegration(integrationId);
    if (!integration) throw new Error('Integration not found');

    const result = await this.connector.getCustomers(integration, body);
    return { result };
  }

  @Post('integrations/:integrationId/connector/sales-orders')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'integration_manager')
  @ApiOperation({ summary: 'Get sales orders from ERP' })
  @ApiParam({ name: 'integrationId', description: 'Integration ID' })
  async getErpSalesOrders(
    @CurrentUser() user: User,
    @Param('integrationId') integrationId: string,
    @Body() body: { page?: number; limit?: number; filter?: Record<string, any> },
  ) {
    const integration = await this.integrationsService.getIntegration(integrationId);
    if (!integration) throw new Error('Integration not found');

    const result = await this.connector.getSalesOrders(integration, body);
    return { result };
  }
}