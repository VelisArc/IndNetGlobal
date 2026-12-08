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
  HttpCode,
  HttpStatus,
  UseGuards,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { CurrentUser } from '../../auth/current-user.decorator';
import { User } from '../../iam/entities/user.entity';

import { IntegrationConnectorsLibraryService } from '../services/integration-connectors-library.service';
import {
  Connector,
  ConnectorType,
  ConnectorCategory,
  ConnectorStatus,
  ConnectorTemplate,
  ConnectorCredential,
  ConnectorExecution,
  ConnectorMarketplaceListing,
  ConnectorInstallation,
} from '../entities';

@ApiTags('Integration Connectors Library')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('integration-connectors-library')
export class IntegrationConnectorsLibraryController {
  constructor(private readonly service: IntegrationConnectorsLibraryService) {}

  // ============================================================
  // Connectors Endpoints
  // ============================================================

  @Post('connectors')
  @ApiOperation({ summary: 'Create a new connector' })
  @ApiResponse({ status: 201, description: 'Connector created successfully' })
  async createConnector(
    @CurrentUser() user: User,
    @Body() data: Partial<Connector>,
  ) {
    return this.service.createConnector(user.organization_id, user.id, data);
  }

  @Get('connectors')
  @ApiOperation({ summary: 'List connectors' })
  @ApiResponse({ status: 200, description: 'List of connectors' })
  async listConnectors(
    @CurrentUser() user: User,
    @Query('type') type?: ConnectorType,
    @Query('category') category?: ConnectorCategory,
    @Query('status') status?: ConnectorStatus,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
  ) {
    return this.service.listConnectors(user.organization_id, { type, category, status, page, limit });
  }

  @Get('connectors/:id')
  @ApiOperation({ summary: 'Get connector by ID' })
  @ApiResponse({ status: 200, description: 'Connector details' })
  async getConnector(
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.findConnector(id, user.organization_id);
  }

  @Put('connectors/:id')
  @ApiOperation({ summary: 'Update connector' })
  @ApiResponse({ status: 200, description: 'Connector updated' })
  async updateConnector(
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() data: Partial<Connector>,
  ) {
    return this.service.updateConnector(id, user.organization_id, data);
  }

  @Delete('connectors/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete (archive) connector' })
  @ApiResponse({ status: 204, description: 'Connector archived' })
  async deleteConnector(
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.deleteConnector(id, user.organization_id);
  }

  // ============================================================
  // Connector Templates Endpoints
  // ============================================================

  @Post('templates')
  @ApiOperation({ summary: 'Create a new connector template' })
  @ApiResponse({ status: 201, description: 'Connector template created' })
  async createConnectorTemplate(
    @CurrentUser() user: User,
    @Body() data: Partial<ConnectorTemplate>,
  ) {
    return this.service.createConnectorTemplate(user.organization_id, user.id, data);
  }

  @Get('templates')
  @ApiOperation({ summary: 'List connector templates' })
  @ApiResponse({ status: 200, description: 'List of connector templates' })
  async listConnectorTemplates(
    @CurrentUser() user: User,
    @Query('type') type?: ConnectorType,
    @Query('category') category?: ConnectorCategory,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
  ) {
    return this.service.listConnectorTemplates(user.organization_id, { type, category, page, limit });
  }

  @Get('templates/:id')
  @ApiOperation({ summary: 'Get connector template by ID' })
  @ApiResponse({ status: 200, description: 'Connector template details' })
  async getConnectorTemplate(
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.findConnectorTemplate(id, user.organization_id);
  }

  // ============================================================
  // Connector Credentials Endpoints
  // ============================================================

  @Post('connectors/:connectorId/credentials')
  @ApiOperation({ summary: 'Create a new connector credential' })
  @ApiResponse({ status: 201, description: 'Connector credential created' })
  async createConnectorCredential(
    @CurrentUser() user: User,
    @Param('connectorId', ParseUUIDPipe) connectorId: string,
    @Body() data: Partial<ConnectorCredential>,
  ) {
    return this.service.createConnectorCredential(user.organization_id, connectorId, user.id, data);
  }

  @Get('credentials')
  @ApiOperation({ summary: 'List connector credentials' })
  @ApiResponse({ status: 200, description: 'List of connector credentials' })
  async listConnectorCredentials(
    @CurrentUser() user: User,
    @Query('connectorId') connectorId?: string,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
  ) {
    return this.service.listConnectorCredentials(user.organization_id, { connectorId, page, limit });
  }

  @Get('credentials/:id')
  @ApiOperation({ summary: 'Get connector credential by ID' })
  @ApiResponse({ status: 200, description: 'Connector credential details' })
  async getConnectorCredential(
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.findConnectorCredential(id, user.organization_id);
  }

  // ============================================================
  // Connector Executions Endpoints
  // ============================================================

  @Post('connectors/:connectorId/executions')
  @ApiOperation({ summary: 'Create a new connector execution' })
  @ApiResponse({ status: 201, description: 'Connector execution created' })
  async createConnectorExecution(
    @CurrentUser() user: User,
    @Param('connectorId', ParseUUIDPipe) connectorId: string,
    @Body() data: Partial<ConnectorExecution>,
  ) {
    return this.service.createConnectorExecution(user.organization_id, connectorId, user.id, data);
  }

  @Get('executions')
  @ApiOperation({ summary: 'List connector executions' })
  @ApiResponse({ status: 200, description: 'List of connector executions' })
  async listConnectorExecutions(
    @CurrentUser() user: User,
    @Query('connectorId') connectorId?: string,
    @Query('status') status?: string,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
  ) {
    return this.service.listConnectorExecutions(user.organization_id, { connectorId, status, page, limit });
  }

  @Get('executions/:id')
  @ApiOperation({ summary: 'Get connector execution by ID' })
  @ApiResponse({ status: 200, description: 'Connector execution details' })
  async getConnectorExecution(
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.findConnectorExecution(id, user.organization_id);
  }

  // ============================================================
  // Marketplace Endpoints
  // ============================================================

  @Post('marketplace/listings')
  @ApiOperation({ summary: 'Create a new marketplace listing' })
  @ApiResponse({ status: 201, description: 'Marketplace listing created' })
  async createMarketplaceListing(
    @CurrentUser() user: User,
    @Body() data: Partial<ConnectorMarketplaceListing>,
  ) {
    return this.service.createMarketplaceListing(user.organization_id, user.id, data);
  }

  @Get('marketplace/listings')
  @ApiOperation({ summary: 'List marketplace listings' })
  @ApiResponse({ status: 200, description: 'List of marketplace listings' })
  async listMarketplaceListings(
    @CurrentUser() user: User,
    @Query('type') type?: ConnectorType,
    @Query('category') category?: ConnectorCategory,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
  ) {
    return this.service.listMarketplaceListings({ type, category, page, limit });
  }

  @Get('marketplace/listings/:id')
  @ApiOperation({ summary: 'Get marketplace listing by ID' })
  @ApiResponse({ status: 200, description: 'Marketplace listing details' })
  async getMarketplaceListing(
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.findMarketplaceListing(id);
  }

  @Post('marketplace/listings/:listingId/install')
  @ApiOperation({ summary: 'Install a connector from marketplace' })
  @ApiResponse({ status: 201, description: 'Connector installed' })
  async installConnector(
    @CurrentUser() user: User,
    @Param('listingId', ParseUUIDPipe) listingId: string,
    @Body('config') config: Record<string, any>,
  ) {
    return this.service.installConnector(listingId, user.organization_id, user.id, config);
  }
}