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
  Req,
  ParseUUIDPipe,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { Role } from '../auth/dto/login.dto';
import { IntegrationHubService } from './integration-hub.service';
import { IntegrationInstance } from './entities/integration-instance.entity';

@Controller('api/v1/smart-integration-hub')
@UseGuards(JwtAuthGuard, RolesGuard)
export class IntegrationHubController {
  constructor(private readonly hub: IntegrationHubService) {}

  // --------------------------------------------------------------
  // Connectors (templates)
  // --------------------------------------------------------------
  @Get('connectors')
  listConnectors(@Query() query: { search?: string; type?: string; category?: string; status?: string; page?: string; limit?: string }) {
    return this.hub.listConnectors({ ...query, page: Number(query.page) || 1, limit: Number(query.limit) || 20 });
  }

  @Get('connectors/:id')
  getConnector(@Param('id', ParseUUIDPipe) id: string) {
    return this.hub.getConnector(id);
  }

  @Post('connectors')
  @Roles(Role.ORG_ADMIN, Role.OPERATIONS_MANAGER)
  createConnector(@Body() body: any) {
    return this.hub.createConnector(body);
  }

  // --------------------------------------------------------------
  // Instances
  // --------------------------------------------------------------
  @Get('instances')
  listInstances(
    @Req() req: any,
    @Query() query: { search?: string; status?: string; connector_id?: string; page?: string; limit?: string },
  ) {
    return this.hub.listInstances(req.user.organization_id, {
      ...query,
      page: Number(query.page) || 1,
      limit: Number(query.limit) || 20,
    });
  }

  @Post('connectors/:connectorId/install')
  @Roles(Role.ORG_ADMIN, Role.OPERATIONS_MANAGER)
  installConnector(
    @Req() req: any,
    @Param('connectorId', ParseUUIDPipe) connectorId: string,
    @Body() body: {
      name: string;
      config?: Record<string, any>;
      credentials?: Record<string, any>;
      field_mappings?: Record<string, any>;
      sync_config?: any;
      webhook_config?: any;
    },
  ) {
    return this.hub.installConnector(req.user.organization_id, connectorId, body);
  }

  @Get('instances/:id')
  getInstance(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.hub.getInstance(req.user.organization_id, id);
  }

  @Put('instances/:id')
  @Roles(Role.ORG_ADMIN, Role.OPERATIONS_MANAGER)
  updateInstance(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Partial<IntegrationInstance>,
  ) {
    return this.hub.updateInstance(req.user.organization_id, id, body);
  }

  @Delete('instances/:id')
  @Roles(Role.ORG_ADMIN)
  deleteInstance(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.hub.deleteInstance(req.user.organization_id, id);
  }

  // --------------------------------------------------------------
  // Test & Sync
  // --------------------------------------------------------------
  @Post('instances/:id/test')
  testConnection(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.hub.testConnection(req.user.organization_id, id);
  }

  @Post('instances/:id/sync')
  syncInstance(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.hub.syncInstance(req.user.organization_id, id);
  }

  @Get('instances/:id/syncs')
  listSyncs(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: { limit?: string },
  ) {
    return this.hub.listSyncs(req.user.organization_id, id, query.limit ? parseInt(query.limit, 10) : 50);
  }

  // --------------------------------------------------------------
  // Mappings
  // --------------------------------------------------------------
  @Get('instances/:id/mappings')
  listMappings(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.hub.listMappings(req.user.organization_id, id);
  }

  @Post('instances/:id/mappings')
  @Roles(Role.ORG_ADMIN, Role.OPERATIONS_MANAGER)
  createMapping(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { source_field: string; target_field: string; transform?: string },
  ) {
    return this.hub.createMapping(req.user.organization_id, id, body);
  }
}
