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
import { IntegrationService } from './integration.service';
import { IntegrationEntity, IntegrationStatus, IntegrationCategory } from './entities/integration.entity';
import { ConnectorEntity, ConnectorType, ConnectorStatus, AuthType } from './entities/connector.entity';
import { WebhookEntity, WebhookEvent, WebhookStatus } from './entities/webhook.entity';
import { WebhookEventEntity, WebhookEventStatus } from './entities/webhook-event.entity';
import { ApiEndpointEntity, HttpMethod, EndpointType } from './entities/api-endpoint.entity';
import { TransformationEntity, TransformationType, TransformationDirection } from './entities/transformation.entity';
import { CredentialEntity, CredentialType, CredentialStatus } from './entities/credential.entity';
import { SyncJobEntity, SyncJobStatus, SyncDirection, SyncMode } from './entities/sync-job.entity';
import { IntegrationLogEntity, IntegrationLogLevel, IntegrationLogCategory } from './entities/integration-log.entity';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { OrgScopeGuard } from '../guards/org-scope.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { User } from '../iam/entities/user.entity';

@ApiTags('integration')
@ApiBearerAuth()
@Controller('api/v1/private/integration')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class IntegrationController {
  constructor(private readonly integrationService: IntegrationService) {}

  // ============================================================
  // Integration Management
  // ============================================================

  @Post()
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin')
  @ApiOperation({ summary: 'Create a new integration' })
  @ApiResponse({ status: 201, type: IntegrationEntity })
  async createIntegration(
    @CurrentUser() user: User,
    @Body() dto: {
      name: string;
      description?: string;
      category?: IntegrationCategory;
      connector_id?: string;
      configuration?: Record<string, any>;
      field_mappings?: Record<string, any>;
      sync_settings?: Record<string, any>;
      error_handling?: Record<string, any>;
    },
  ): Promise<IntegrationEntity> {
    return this.integrationService.createIntegration({ organization_id: user.organization_id, ...dto }, user.id);
  }

  @Get()
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'procurement_manager', 'viewer')
  @ApiOperation({ summary: 'List integrations' })
  @ApiResponse({ status: 200, schema: { type: 'object', properties: { items: { type: 'array', items: { $ref: '#/components/schemas/IntegrationEntity' } }, total: { type: 'number' } } } })
  async listIntegrations(
    @CurrentUser() user: User,
    @Query('status') status?: IntegrationStatus,
    @Query('category') category?: IntegrationCategory,
    @Query('connector_id') connector_id?: string,
    @Query('page') page = 1,
    @Query('limit') limit = 20,
  ): Promise<{ items: IntegrationEntity[]; total: number }> {
    return this.integrationService.listIntegrations(user.organization_id, { status, category, connector_id }, Number(page), Number(limit));
  }

  @Put(':id')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin')
  @ApiOperation({ summary: 'Update integration' })
  @ApiResponse({ status: 200, type: IntegrationEntity })
  async updateIntegration(
    @CurrentUser() user: User,
    @Param('id') id: string,
    @Body() dto: Partial<{
      name: string;
      description: string;
      category: IntegrationCategory;
      configuration: Record<string, any>;
      field_mappings: Record<string, any>;
      sync_settings: Record<string, any>;
      error_handling: Record<string, any>;
      status: IntegrationStatus;
    }>,
  ): Promise<IntegrationEntity> {
    return this.integrationService.updateIntegration(user.organization_id, id, dto, user.id);
  }

  @Delete(':id')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete integration' })
  @ApiResponse({ status: 204 })
  async deleteIntegration(
    @CurrentUser() user: User,
    @Param('id') id: string,
  ): Promise<void> {
    return this.integrationService.deleteIntegration(user.organization_id, id, user.id);
  }

  @Post(':id/activate')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin')
  @ApiOperation({ summary: 'Activate integration' })
  @ApiResponse({ status: 200, type: IntegrationEntity })
  async activateIntegration(
    @CurrentUser() user: User,
    @Param('id') id: string,
  ): Promise<IntegrationEntity> {
    return this.integrationService.activateIntegration(user.organization_id, id, user.id);
  }

  @Post(':id/pause')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin')
  @ApiOperation({ summary: 'Pause integration' })
  @ApiResponse({ status: 200, type: IntegrationEntity })
  async pauseIntegration(
    @CurrentUser() user: User,
    @Param('id') id: string,
  ): Promise<IntegrationEntity> {
    return this.integrationService.pauseIntegration(user.organization_id, id, user.id);
  }

  // ============================================================
  // Connector Management
  // ============================================================

  @Post('connectors')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin')
  @ApiOperation({ summary: 'Create a new connector' })
  @ApiResponse({ status: 201, type: ConnectorEntity })
  async createConnector(
    @CurrentUser() user: User,
    @Body() dto: {
      name: string;
      slug: string;
      version: string;
      description?: string;
      type?: ConnectorType;
      base_config?: Record<string, any>;
      auth_type?: AuthType;
      auth_config?: Record<string, any>;
      endpoints?: Record<string, any>;
      schemas?: Record<string, any>;
      rate_limits?: Record<string, any>;
      retry_policy?: Record<string, any>;
      is_official?: boolean;
      is_custom?: boolean;
    },
  ): Promise<ConnectorEntity> {
    return this.integrationService.createConnector({ ...dto, organization_id: user.organization_id }, user.id);
  }

  @Get('connectors')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'procurement_manager', 'viewer')
  @ApiOperation({ summary: 'List connectors' })
  @ApiResponse({ status: 200, schema: { type: 'object', properties: { items: { type: 'array', items: { $ref: '#/components/schemas/ConnectorEntity' } }, total: { type: 'number' } } } })
  async listConnectors(
    @CurrentUser() user: User,
    @Query('type') type?: ConnectorType,
    @Query('status') status?: ConnectorStatus,
    @Query('is_official') is_official?: boolean,
    @Query('page') page = 1,
    @Query('limit') limit = 20,
  ): Promise<{ items: ConnectorEntity[]; total: number }> {
    return this.integrationService.listConnectors(user.organization_id, { type, status, is_official }, Number(page), Number(limit));
  }

  @Get('connectors/:connectorId')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'procurement_manager', 'viewer')
  @ApiOperation({ summary: 'Get connector by ID' })
  @ApiResponse({ status: 200, type: ConnectorEntity })
  async getConnector(
    @CurrentUser() user: User,
    @Param('connectorId') connectorId: string,
  ): Promise<ConnectorEntity> {
    return this.integrationService.getConnector(connectorId);
  }

  @Post('connectors/:connectorId/install')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin')
  @ApiOperation({ summary: 'Install connector as integration' })
  @ApiResponse({ status: 201, type: IntegrationEntity })
  async installConnector(
    @CurrentUser() user: User,
    @Param('connectorId') connectorId: string,
    @Body() dto: { configuration?: Record<string, any> },
  ): Promise<IntegrationEntity> {
    return this.integrationService.installConnector(user.organization_id, connectorId, user.id, dto.configuration);
  }

  // ============================================================
  // Webhook Management
  // ============================================================

  @Post('webhooks')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin')
  @ApiOperation({ summary: 'Create webhook' })
  @ApiResponse({ status: 201, type: WebhookEntity })
  async createWebhook(
    @CurrentUser() user: User,
    @Body() dto: {
      url: string;
      name: string;
      description?: string;
      events?: WebhookEvent[];
      headers?: Record<string, string>;
      filters?: Record<string, any>;
      retry_policy?: Record<string, any>;
      verify_ssl?: boolean;
      timeout_seconds?: number;
      integration_id?: string;
    },
  ): Promise<WebhookEntity> {
    return this.integrationService.createWebhook({ organization_id: user.organization_id, ...dto }, user.id);
  }

  @Get('webhooks')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'procurement_manager', 'viewer')
  @ApiOperation({ summary: 'List webhooks' })
  @ApiResponse({ status: 200, schema: { type: 'object', properties: { items: { type: 'array', items: { $ref: '#/components/schemas/WebhookEntity' } }, total: { type: 'number' } } } })
  async listWebhooks(
    @CurrentUser() user: User,
    @Query('page') page = 1,
    @Query('limit') limit = 20,
  ): Promise<{ items: WebhookEntity[]; total: number }> {
    return this.integrationService.listWebhooks(user.organization_id, Number(page), Number(limit));
  }

  @Get('webhooks/:webhookId')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'procurement_manager', 'viewer')
  @ApiOperation({ summary: 'Get webhook by ID' })
  @ApiResponse({ status: 200, type: WebhookEntity })
  async getWebhook(
    @CurrentUser() user: User,
    @Param('webhookId') webhookId: string,
  ): Promise<WebhookEntity> {
    return this.integrationService.getWebhook(user.organization_id, webhookId);
  }

  @Put('webhooks/:webhookId')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin')
  @ApiOperation({ summary: 'Update webhook' })
  @ApiResponse({ status: 200, type: WebhookEntity })
  async updateWebhook(
    @CurrentUser() user: User,
    @Param('webhookId') webhookId: string,
    @Body() dto: Partial<{
      name: string;
      description: string;
      url: string;
      events: WebhookEvent[];
      headers: Record<string, string>;
      filters: Record<string, any>;
      retry_policy: Record<string, any>;
      status: WebhookStatus;
      verify_ssl: boolean;
      timeout_seconds: number;
    }>,
  ): Promise<WebhookEntity> {
    return this.integrationService.updateWebhook(user.organization_id, webhookId, dto);
  }

  @Delete('webhooks/:webhookId')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete webhook' })
  @ApiResponse({ status: 204 })
  async deleteWebhook(
    @CurrentUser() user: User,
    @Param('webhookId') webhookId: string,
  ): Promise<void> {
    return this.integrationService.deleteWebhook(user.organization_id, webhookId);
  }

  @Post('webhooks/:webhookId/trigger')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'procurement_manager')
  @ApiOperation({ summary: 'Trigger webhook manually' })
  @ApiResponse({ status: 200, type: WebhookEventEntity })
  async triggerWebhook(
    @CurrentUser() user: User,
    @Param('webhookId') webhookId: string,
    @Body() dto: { event_type: WebhookEvent; payload: Record<string, any> },
  ): Promise<WebhookEventEntity> {
    return this.integrationService.triggerWebhook(user.organization_id, webhookId, dto.event_type, dto.payload);
  }

  // ============================================================
  // API Endpoint Management
  // ============================================================

  @Post('api-endpoints')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin')
  @ApiOperation({ summary: 'Create API endpoint' })
  @ApiResponse({ status: 201, type: ApiEndpointEntity })
  async createApiEndpoint(
    @CurrentUser() user: User,
    @Body() dto: {
      name: string;
      description?: string;
      method: HttpMethod;
      path: string;
      endpoint_type?: EndpointType;
      request_schema?: Record<string, any>;
      response_schema?: Record<string, any>;
      query_params?: Record<string, any>;
      path_params?: Record<string, any>;
      headers?: Record<string, any>;
      auth_config?: Record<string, any>;
      rate_limit?: Record<string, any>;
      caching?: Record<string, any>;
      transformation?: Record<string, any>;
      integration_id?: string;
    },
  ): Promise<ApiEndpointEntity> {
    return this.integrationService.createApiEndpoint(user.organization_id, dto, user.id);
  }

  @Get('api-endpoints')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'procurement_manager', 'viewer')
  @ApiOperation({ summary: 'List API endpoints' })
  @ApiResponse({ status: 200, schema: { type: 'object', properties: { items: { type: 'array', items: { $ref: '#/components/schemas/ApiEndpointEntity' } }, total: { type: 'number' } } } })
  async listApiEndpoints(
    @CurrentUser() user: User,
    @Query('page') page = 1,
    @Query('limit') limit = 20,
  ): Promise<{ items: ApiEndpointEntity[]; total: number }> {
    return this.integrationService.listApiEndpoints(user.organization_id, Number(page), Number(limit));
  }

  @Get('api-endpoints/:endpointId')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'procurement_manager', 'viewer')
  @ApiOperation({ summary: 'Get API endpoint by ID' })
  @ApiResponse({ status: 200, type: ApiEndpointEntity })
  async getApiEndpoint(
    @CurrentUser() user: User,
    @Param('endpointId') endpointId: string,
  ): Promise<ApiEndpointEntity> {
    return this.integrationService.getApiEndpoint(user.organization_id, endpointId);
  }

  // ============================================================
  // Transformation Management
  // ============================================================

  @Post('transformations')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin')
  @ApiOperation({ summary: 'Create transformation' })
  @ApiResponse({ status: 201, type: TransformationEntity })
  async createTransformation(
    @CurrentUser() user: User,
    @Body() dto: {
      name: string;
      description?: string;
      type: TransformationType;
      direction?: TransformationDirection;
      source_schema?: Record<string, any>;
      target_schema?: Record<string, any>;
      mapping_rules?: Record<string, any>;
      conditions?: Record<string, any>;
      custom_code?: Record<string, any>;
      integration_id?: string;
    },
  ): Promise<TransformationEntity> {
    return this.integrationService.createTransformation(user.organization_id, dto, user.id);
  }

  @Get('transformations')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'procurement_manager', 'viewer')
  @ApiOperation({ summary: 'List transformations' })
  @ApiResponse({ status: 200, schema: { type: 'object', properties: { items: { type: 'array', items: { $ref: '#/components/schemas/TransformationEntity' } }, total: { type: 'number' } } } })
  async listTransformations(
    @CurrentUser() user: User,
    @Query('page') page = 1,
    @Query('limit') limit = 20,
  ): Promise<{ items: TransformationEntity[]; total: number }> {
    return this.integrationService.listTransformations(user.organization_id, Number(page), Number(limit));
  }

  @Get('transformations/:transformationId')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'procurement_manager', 'viewer')
  @ApiOperation({ summary: 'Get transformation by ID' })
  @ApiResponse({ status: 200, type: TransformationEntity })
  async getTransformation(
    @CurrentUser() user: User,
    @Param('transformationId') transformationId: string,
  ): Promise<TransformationEntity> {
    return this.integrationService.getTransformation(user.organization_id, transformationId);
  }

  // ============================================================
  // Credential Management
  // ============================================================

  @Post('credentials')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin')
  @ApiOperation({ summary: 'Create credential' })
  @ApiResponse({ status: 201, type: CredentialEntity })
  async createCredential(
    @CurrentUser() user: User,
    @Body() dto: {
      name: string;
      description?: string;
      type: CredentialType;
      data: Record<string, any>;
      expires_at?: Date;
    },
  ): Promise<CredentialEntity> {
    return this.integrationService.createCredential({ organization_id: user.organization_id, ...dto }, user.id);
  }

  @Get('credentials')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'procurement_manager', 'viewer')
  @ApiOperation({ summary: 'List credentials' })
  @ApiResponse({ status: 200, schema: { type: 'object', properties: { items: { type: 'array', items: { $ref: '#/components/schemas/CredentialEntity' } }, total: { type: 'number' } } } })
  async listCredentials(
    @CurrentUser() user: User,
    @Query('page') page = 1,
    @Query('limit') limit = 20,
  ): Promise<{ items: CredentialEntity[]; total: number }> {
    return this.integrationService.listCredentials(user.organization_id, Number(page), Number(limit));
  }

  @Get('credentials/:credentialId')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'procurement_manager', 'viewer')
  @ApiOperation({ summary: 'Get credential by ID' })
  @ApiResponse({ status: 200, type: CredentialEntity })
  async getCredential(
    @CurrentUser() user: User,
    @Param('credentialId') credentialId: string,
  ): Promise<CredentialEntity> {
    return this.integrationService.getCredential(user.organization_id, credentialId);
  }

  @Get('credentials/:credentialId/decrypt')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin')
  @ApiOperation({ summary: 'Get decrypted credential (sensitive)' })
  @ApiResponse({ status: 200, schema: { type: 'object', properties: { data: { type: 'object' } } } })
  async getDecryptedCredential(
    @CurrentUser() user: User,
    @Param('credentialId') credentialId: string,
  ): Promise<Record<string, any>> {
    return this.integrationService.getDecryptedCredential(user.organization_id, credentialId);
  }

  @Post('credentials/:credentialId/rotate')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin')
  @ApiOperation({ summary: 'Rotate credential' })
  @ApiResponse({ status: 200, type: CredentialEntity })
  async rotateCredential(
    @CurrentUser() user: User,
    @Param('credentialId') credentialId: string,
    @Body() dto: { data: Record<string, any> },
  ): Promise<CredentialEntity> {
    return this.integrationService.rotateCredential(user.organization_id, credentialId, dto.data, user.id);
  }

  // ============================================================
  // Sync Job Management
  // ============================================================

  @Post(':id/sync')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'procurement_manager')
  @ApiOperation({ summary: 'Trigger sync for integration' })
  @ApiResponse({ status: 201, type: SyncJobEntity })
  async triggerSync(
    @CurrentUser() user: User,
    @Param('id') integrationId: string,
    @Body() dto: {
      direction?: SyncDirection;
      mode?: SyncMode;
      filters?: Record<string, any>;
      field_selection?: Record<string, any>;
      scheduled_at?: Date;
    },
  ): Promise<SyncJobEntity> {
    return this.integrationService.createSyncJob({ integration_id: integrationId, ...dto }, user.id);
  }

  @Get(':id')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'procurement_manager', 'viewer')
  @ApiOperation({ summary: 'Get integration by ID' })
  @ApiResponse({ status: 200, type: IntegrationEntity })
  async getIntegration(
    @CurrentUser() user: User,
    @Param('id') id: string,
  ): Promise<IntegrationEntity> {
    return this.integrationService.getIntegration(user.organization_id, id);
  }

  @Get(':id/sync-jobs')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'procurement_manager', 'viewer')
  @ApiOperation({ summary: 'List sync jobs for integration' })
  @ApiResponse({ status: 200, schema: { type: 'object', properties: { items: { type: 'array', items: { $ref: '#/components/schemas/SyncJobEntity' } }, total: { type: 'number' } } } })
  async listSyncJobs(
    @CurrentUser() user: User,
    @Param('id') integrationId: string,
    @Query('page') page = 1,
    @Query('limit') limit = 20,
  ): Promise<{ items: SyncJobEntity[]; total: number }> {
    return this.integrationService.listSyncJobs(user.organization_id, integrationId, Number(page), Number(limit));
  }

  @Get('sync-jobs/:jobId')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'procurement_manager', 'viewer')
  @ApiOperation({ summary: 'Get sync job by ID' })
  @ApiResponse({ status: 200, type: SyncJobEntity })
  async getSyncJob(
    @CurrentUser() user: User,
    @Param('jobId') jobId: string,
  ): Promise<SyncJobEntity> {
    return this.integrationService.getSyncJob(user.organization_id, jobId);
  }

  // ============================================================
  // Logs
  // ============================================================

  @Get(':id/logs')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'procurement_manager', 'viewer')
  @ApiOperation({ summary: 'Get integration logs' })
  @ApiResponse({ status: 200, schema: { type: 'object', properties: { items: { type: 'array', items: { $ref: '#/components/schemas/IntegrationLogEntity' } }, total: { type: 'number' } } } })
  async getLogs(
    @CurrentUser() user: User,
    @Param('id') integrationId: string,
    @Query('sync_job_id') sync_job_id?: string,
    @Query('webhook_id') webhook_id?: string,
    @Query('level') level?: IntegrationLogLevel,
    @Query('category') category?: IntegrationLogCategory,
    @Query('page') page = 1,
    @Query('limit') limit = 100,
  ): Promise<{ items: IntegrationLogEntity[]; total: number }> {
    return this.integrationService.getLogs(integrationId, { sync_job_id, webhook_id, level, category }, Number(page), Number(limit));
  }
}
