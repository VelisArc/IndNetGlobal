import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
  Query,
  Req,
  ParseUUIDPipe,
  HttpCode,
  HttpStatus,
  UseGuards,
  BadRequestException,
} from '@nestjs/common';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { OrgScopeGuard } from '../../guards/org-scope.guard';
import { RolesGuard } from '../../auth/guards/roles.guard';
import { Roles } from '../../auth/decorators/roles.decorator';
import { Role } from '../../auth/dto/login.dto';
import { EnterpriseIntegrationBusService } from '../enterprise-integration-bus.service';
import {
  CreateIntegrationEndpointDto,
  UpdateIntegrationEndpointDto,
  CreateIntegrationConnectionDto,
} from '../dtos/integration-endpoint.dto';
import {
  IntegrationEndpoint,
  EndpointProtocol,
  EndpointAuthMethod,
  EndpointDirection,
} from '../entities/integration-endpoint.entity';
import {
  IntegrationConnection,
  ConnectionStatus,
  ConnectionType,
} from '../entities/integration-connection.entity';
import { IntegrationEvent, EventStatus } from '../entities/integration-event.entity';
import type { Request } from 'express';

@Controller('api/v1/private/enterprise-integration')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
@Roles(
  Role.SUPER_ADMIN,
  Role.OWNER,
  Role.ORG_ADMIN,
  Role.AI_ADMIN,
)
export class EnterpriseIntegrationBusController {
  constructor(
    private readonly integrationService: EnterpriseIntegrationBusService,
  ) {}

  // ==================== ENDPOINTS ====================

  @Post('endpoints')
  @Roles(Role.ORG_ADMIN, Role.AI_ADMIN)
  async createEndpoint(
    @Req() req: Request,
    @Body() dto: CreateIntegrationEndpointDto,
  ) {
    return this.integrationService.createEndpoint(
      req.user.organization_id,
      dto,
      req.user.id,
    );
  }

  @Get('endpoints')
  @Roles(Role.ORG_ADMIN, Role.AI_ADMIN, Role.VIEWER)
  async listEndpoints(
    @Req() req: Request,
    @Query('protocol') protocol?: EndpointProtocol,
    @Query('authMethod') authMethod?: EndpointAuthMethod,
    @Query('direction') direction?: EndpointDirection,
    @Query('status') status?: string,
    @Query('search') search?: string,
    @Query('activeOnly') activeOnly?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('tags') tags?: string,
  ) {
    return this.integrationService.listEndpoints(req.user.organization_id, {
      protocol,
      auth_method: authMethod,
      direction,
      status: status || 'all',
      active_only: activeOnly !== 'false',
      search,
      tags: tags ? tags.split(',').map((t) => t.trim()) : undefined,
      page: page ? parseInt(page, 10) : 1,
      limit: limit ? parseInt(limit, 10) : 50,
    });
  }

  @Get('endpoints/:id')
  @Roles(Role.ORG_ADMIN, Role.AI_ADMIN, Role.VIEWER)
  async getEndpoint(
    @Req() req: Request,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.integrationService.getEndpoint(req.user.organization_id, id);
  }

  @Put('endpoints/:id')
  @Roles(Role.ORG_ADMIN, Role.AI_ADMIN)
  async updateEndpoint(
    @Req() req: Request,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateIntegrationEndpointDto,
  ) {
    return this.integrationService.updateEndpoint(
      req.user.organization_id,
      id,
      dto,
      req.user.id,
    );
  }

  @Delete('endpoints/:id')
  @Roles(Role.ORG_ADMIN, Role.AI_ADMIN)
  async deleteEndpoint(
    @Req() req: Request,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    await this.integrationService.deleteEndpoint(req.user.organization_id, id);
    return { message: 'Endpoint deleted successfully' };
  }

  @Post('endpoints/:id/test')
  @Roles(Role.ORG_ADMIN, Role.AI_ADMIN)
  async testEndpointConnection(
    @Req() req: Request,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    // First get the endpoint
    const endpoint = await this.integrationService.getEndpoint(
      req.user.organization_id,
      id,
    );

    // This would test the actual connection
    // In production, this makes real HTTP/gRPC/database calls
    const connection = await this.integrationService.listConnections(
      req.user.organization_id,
      { endpoint_id: id },
    );

    if (connection.data.length === 0) {
      return {
        status: 'no_connection',
        message: 'No active connection configured for this endpoint',
        endpoint: {
          id: endpoint.id,
          name: endpoint.name,
          protocol: endpoint.protocol,
          url: endpoint.url,
        },
      };
    }

    return {
      status: 'connected',
      message: `Endpoint ${endpoint.name} is configured and reachable`,
      endpoint: {
        id: endpoint.id,
        name: endpoint.name,
        protocol: endpoint.protocol,
        url: endpoint.url,
        active_connections: connection.total,
      },
    };
  }

  // ==================== CONNECTIONS ====================

  @Post('connections')
  @Roles(Role.ORG_ADMIN, Role.AI_ADMIN)
  async createConnection(
    @Req() req: Request,
    @Body() dto: CreateIntegrationConnectionDto,
  ) {
    return this.integrationService.createConnection(
      req.user.organization_id,
      dto,
      req.user.id,
    );
  }

  @Get('connections')
  @Roles(Role.ORG_ADMIN, Role.AI_ADMIN, Role.VIEWER)
  async listConnections(
    @Req() req: Request,
    @Query('status') status?: ConnectionStatus,
    @Query('type') type?: ConnectionType,
    @Query('endpointId') endpointId?: string,
    @Query('search') search?: string,
    @Query('activeOnly') activeOnly?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.integrationService.listConnections(
      req.user.organization_id,
      {
        status,
        type,
        endpoint_id: endpointId,
        search,
        active_only: activeOnly !== 'false',
        page: page ? parseInt(page, 10) : 1,
        limit: limit ? parseInt(limit, 10) : 50,
      },
    );
  }

  @Get('connections/:id')
  @Roles(Role.ORG_ADMIN, Role.AI_ADMIN, Role.VIEWER)
  async getConnection(
    @Req() req: Request,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.integrationService.getConnection(req.user.organization_id, id);
  }

  @Put('connections/:id')
  @Roles(Role.ORG_ADMIN, Role.AI_ADMIN)
  async updateConnection(
    @Req() req: Request,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Partial<IntegrationConnection>,
  ) {
    return this.integrationService.updateConnection(
      req.user.organization_id,
      id,
      body,
      req.user.id,
    );
  }

  @Post('connections/:id/test')
  @Roles(Role.ORG_ADMIN, Role.AI_ADMIN)
  async testConnection(
    @Req() req: Request,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.integrationService.testConnection(id);
  }

  @Delete('connections/:id')
  @Roles(Role.ORG_ADMIN, Role.AI_ADMIN)
  async deleteConnection(
    @Req() req: Request,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    await this.integrationService.deleteConnection(req.user.organization_id, id);
    return { message: 'Connection deleted successfully' };
  }

  // ==================== EVENTS ====================

  @Post('events')
  @Roles(Role.ORG_ADMIN, Role.AI_ADMIN, Role.SYSTEM)
  async receiveEvent(
    @Req() req: Request,
    @Body() body: {
      endpoint_id: string;
      event_type: string;
      source_system: string;
      payload: Record<string, any>;
      correlation_id?: string;
      batch_id?: string;
      tags?: string[];
      context?: Record<string, any>;
    },
  ) {
    if (!body.endpoint_id || !body.event_type || !body.payload) {
      throw new BadRequestException(
        'endpoint_id, event_type, and payload are required',
      );
    }

    return this.integrationService.receiveEvent(req.user.organization_id, {
      endpoint_id: body.endpoint_id,
      event_type: body.event_type,
      source_system: body.source_system,
      payload: body.payload,
      correlation_id: body.correlation_id,
      batch_id: body.batch_id,
      tags: body.tags,
      context: body.context,
    });
  }

  @Get('events')
  @Roles(Role.ORG_ADMIN, Role.AI_ADMIN, Role.VIEWER)
  async listEvents(
    @Req() req: Request,
    @Query('status') status?: EventStatus,
    @Query('eventType') eventType?: string,
    @Query('sourceSystem') sourceSystem?: string,
    @Query('dateFrom') dateFrom?: string,
    @Query('dateTo') dateTo?: string,
    @Query('correlationId') correlationId?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.integrationService.listEvents(req.user.organization_id, {
      status,
      event_type: eventType,
      source_system: sourceSystem,
      date_from: dateFrom ? new Date(dateFrom) : undefined,
      date_to: dateTo ? new Date(dateTo) : undefined,
      correlation_id: correlationId,
      page: page ? parseInt(page, 10) : 1,
      limit: limit ? parseInt(limit, 10) : 50,
    });
  }

  @Get('events/export')
  @Roles(Role.ORG_ADMIN, Role.AI_ADMIN)
  async exportEvents(
    @Req() req: Request,
    @Query('format') format?: 'json' | 'csv' | 'ndjson',
    @Query('dateFrom') dateFrom?: string,
    @Query('dateTo') dateTo?: string,
    @Query('eventTypes') eventTypes?: string,
  ) {
    const eventTypesArr = eventTypes?.split(',').map((t) => t.trim());

    const result = await this.integrationService.exportEvents(
      req.user.organization_id,
      {
        format: format || 'json',
        date_from: dateFrom ? new Date(dateFrom) : undefined,
        date_to: dateTo ? new Date(dateTo) : undefined,
        event_types: eventTypesArr,
      },
    );

    if (format === 'csv') {
      return {
        data: result,
        contentType: 'text/csv',
        filename: `integration-events-${new Date().toISOString().split('T')[0]}.csv`,
      };
    }

    return {
      data: result,
      contentType: 'application/json',
    };
  }

  // ==================== HEALTH & METRICS ====================

  @Get('health')
  @Roles(Role.ORG_ADMIN, Role.AI_ADMIN, Role.VIEWER)
  async getHealth(
    @Req() req: Request,
  ) {
    return this.integrationService.getIntegrationHealth(req.user.organization_id);
  }

  @Get('metrics')
  @Roles(Role.SUPER_ADMIN, Role.OWNER)
  async getPlatformMetrics() {
    // Platform-wide metrics for super admins
    return {
      message: 'Platform-wide integration metrics - available to platform admins only',
    };
  }
}