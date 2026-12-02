import {
  Body,
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Param,
  Query,
  UseGuards,
  ParseUUIDPipe,
  Req,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { IntegrationConnectorsService } from './service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { OrgScopeGuard } from '../guards/org-scope.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { Role } from '../auth/dto/login.dto';
import {
  ConnectorType,
  ConnectorStatus,
  SyncDirection,
  SyncRunStatus,
  SyncTrigger,
  EntityType,
} from './entities';

const integrationRoles = [
  Role.SUPER_ADMIN,
  Role.OWNER,
  Role.WORKSPACE_OWNER,
  Role.ORG_ADMIN,
];

const readRoles = [...integrationRoles, Role.VIEWER];

@Controller('api/v1/private/integrations')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class IntegrationConnectorsController {
  constructor(private readonly integrations: IntegrationConnectorsService) {}

  // ==================== CONNECTOR MANAGEMENT ====================

  @Get()
  @Roles(...readRoles)
  async list(
    @Req() req: any,
    @Query('type') type?: ConnectorType,
    @Query('provider') provider?: string,
    @Query('status') status?: ConnectorStatus,
  ) {
    return this.integrations.listConnectors(req.user.organization_id, { type, provider, status });
  }

  @Post()
  @Roles(...integrationRoles)
  async create(@Req() req: any, @Body() body: any) {
    return this.integrations.createConnector(req.user.organization_id, req.user.id, body);
  }

  @Get(':id')
  @Roles(...readRoles)
  async get(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.integrations.getConnector(id, req.user.organization_id);
  }

  @Patch(':id')
  @Roles(...integrationRoles)
  async update(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    return this.integrations.updateConnector(id, req.user.organization_id, req.user.id, body);
  }

  @Delete(':id')
  @Roles(...integrationRoles)
  @HttpCode(HttpStatus.OK)
  async delete(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    await this.integrations.deleteConnector(id, req.user.organization_id);
    return { deleted: true };
  }

  @Post(':id/test-connection')
  @Roles(...integrationRoles)
  async testConnection(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.integrations.testConnection(req.user.organization_id, id);
  }

  @Post(':id/activate')
  @Roles(...integrationRoles)
  async activate(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.integrations.activateConnector(req.user.organization_id, id, req.user.id);
  }

  @Post(':id/pause')
  @Roles(...integrationRoles)
  async pause(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.integrations.pauseConnector(req.user.organization_id, id, req.user.id);
  }

  // ==================== SYNC MANAGEMENT ====================

  @Post(':id/sync')
  @Roles(...integrationRoles)
  async triggerSync(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: {
      entity_types: EntityType[];
      direction?: SyncDirection;
      filter_criteria?: Record<string, any>;
      sync_options?: Record<string, any>;
      trigger?: SyncTrigger;
    }
  ) {
    return this.integrations.triggerSync(req.user.organization_id, id, req.user.id, body);
  }

  @Get(':id/syncs')
  @Roles(...readRoles)
  async getSyncs(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Query('entityType') entityType?: EntityType,
    @Query('status') status?: SyncRunStatus,
    @Query('trigger') trigger?: SyncTrigger,
    @Query('fromDate') fromDate?: string,
    @Query('toDate') toDate?: string,
    @Query('limit') limit?: number,
    @Query('offset') offset?: number,
  ) {
    return this.integrations.getSyncs(req.user.organization_id, {
      connectorId: id,
      entityType,
      status,
      trigger,
      fromDate: fromDate ? new Date(fromDate) : undefined,
      toDate: toDate ? new Date(toDate) : undefined,
      limit,
      offset,
    });
  }

  @Get('syncs/:syncId')
  @Roles(...readRoles)
  async getSyncById(@Req() req: any, @Param('syncId', ParseUUIDPipe) syncId: string) {
    return this.integrations.getSyncById(req.user.organization_id, syncId);
  }

  @Post('syncs/:syncId/cancel')
  @Roles(...integrationRoles)
  async cancelSync(@Req() req: any, @Param('syncId', ParseUUIDPipe) syncId: string) {
    return this.integrations.cancelSync(req.user.organization_id, syncId, req.user.id);
  }

  // ==================== WEBHOOK MANAGEMENT ====================

  @Post(':id/webhooks')
  @Roles(...integrationRoles)
  async createWebhook(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: {
      event_type: string;
      entity_type: EntityType;
      target_url: string;
      headers?: Record<string, string>;
      filter?: Record<string, any>;
      secret?: string;
    }
  ) {
    return this.integrations.createWebhook(req.user.organization_id, id, req.user.id, body);
  }

  @Get(':id/webhooks')
  @Roles(...readRoles)
  async getWebhooks(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.integrations.getWebhooks(req.user.organization_id, id);
  }

  @Patch('webhooks/:webhookId')
  @Roles(...integrationRoles)
  async updateWebhook(
    @Req() req: any,
    @Param('webhookId', ParseUUIDPipe) webhookId: string,
    @Body() body: Partial<{
      event_type: string;
      entity_type: EntityType;
      target_url: string;
      headers: Record<string, string>;
      filter: Record<string, any>;
      secret: string;
      status: 'active' | 'paused' | 'failed';
    }>
  ) {
    return this.integrations.updateWebhook(req.user.organization_id, webhookId, req.user.id, body);
  }

  @Delete('webhooks/:webhookId')
  @Roles(...integrationRoles)
  @HttpCode(HttpStatus.OK)
  async deleteWebhook(@Req() req: any, @Param('webhookId', ParseUUIDPipe) webhookId: string) {
    await this.integrations.deleteWebhook(req.user.organization_id, webhookId);
    return { deleted: true };
  }

  // Webhook endpoint for receiving external webhooks
  @Post(':id/webhook')
  @HttpCode(HttpStatus.OK)
  async handleWebhook(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() payload: any,
  ) {
    return this.integrations.handleIncomingWebhook(id, payload, req.headers);
  }

  // ==================== TEMPLATE MANAGEMENT ====================

  @Get('templates')
  @Roles(...readRoles)
  async getTemplates(
    @Query('type') type?: ConnectorType,
    @Query('provider') provider?: string,
    @Query('isActive') isActive?: boolean,
  ) {
    return this.integrations.getTemplates({ type, provider, isActive });
  }

  @Post('templates')
  @Roles(...integrationRoles)
  async createTemplate(@Req() req: any, @Body() body: any) {
    return this.integrations.createTemplate(req.user.id, body);
  }

  // ==================== MAPPING MANAGEMENT ====================

  @Get(':id/mappings')
  @Roles(...readRoles)
  async getMappings(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Query('entityType') entityType?: EntityType,
  ) {
    return this.integrations.getMappings(req.user.organization_id, id, entityType);
  }

  @Get(':id/mappings/stats')
  @Roles(...readRoles)
  async getMappingStats(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.integrations.getMappingStats(req.user.organization_id, id);
  }

  @Post('mappings/:mappingId/resolve-conflict')
  @Roles(...integrationRoles)
  async resolveMappingConflict(
    @Req() req: any,
    @Param('mappingId', ParseUUIDPipe) mappingId: string,
    @Body() body: {
      resolution: 'source_wins' | 'destination_wins' | 'merge';
      mergedValues?: Record<string, any>;
    }
  ) {
    return this.integrations.resolveMappingConflict(req.user.organization_id, mappingId, req.user.id, body.resolution, body.mergedValues);
  }

  // ==================== LOGS ====================

  @Get(':id/logs')
  @Roles(...readRoles)
  async getLogs(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Query('syncRunId') syncRunId?: string,
    @Query('level') level?: 'info' | 'warn' | 'error' | 'debug',
    @Query('entityType') entityType?: EntityType,
    @Query('fromDate') fromDate?: string,
    @Query('toDate') toDate?: string,
    @Query('limit') limit?: number,
    @Query('offset') offset?: number,
  ) {
    return this.integrations.getSyncLogs(req.user.organization_id, {
      connectorId: id,
      syncRunId,
      level,
      entityType,
      fromDate: fromDate ? new Date(fromDate) : undefined,
      toDate: toDate ? new Date(toDate) : undefined,
      limit,
      offset,
    });
  }

  // ==================== ANALYTICS ====================

  @Get('stats')
  @Roles(...readRoles)
  async getStats(@Req() req: any) {
    return this.integrations.getConnectorStats(req.user.organization_id);
  }

  @Get('providers')
  @Roles(...readRoles)
  async getProviders() {
    return this.integrations.getProviderInfo();
  }
}
