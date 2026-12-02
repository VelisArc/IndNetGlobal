import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Put,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { OrgScopeGuard } from '../../guards/org-scope.guard';
import { IntegrationsHubService } from '../services/integration-hub.service';

@Controller('api/v1/private/integration-hub')
@UseGuards(JwtAuthGuard, OrgScopeGuard)
export class IntegrationHubController {
  constructor(private readonly service: IntegrationsHubService) {}

  private resolveOrgId(req: any, orgId?: string): string {
    return req?.user?.organization_id || orgId || '';
  }

  @Get('connectors')
  async listConnectors(@Req() req: any, @Query('orgId') orgId?: string) {
    const items = await this.service.listConnectors(this.resolveOrgId(req, orgId));
    return { data: items, total: items.length };
  }

  @Post('connectors')
  async createConnector(
    @Req() req: any,
    @Query('orgId') orgId: string,
    @Body() body: any,
  ) {
    return this.service.createConnector(this.resolveOrgId(req, orgId), body);
  }

  @Post('connectors/from-template/:template')
  async createFromTemplate(
    @Req() req: any,
    @Param('template') template: string,
    @Body() body: any,
  ) {
    return this.service.createFromTemplate(
      this.resolveOrgId(req),
      template,
      body || {},
    );
  }

  @Put('connectors/:id')
  async updateConnector(
    @Req() req: any,
    @Param('id') id: string,
    @Body() body: any,
  ) {
    return this.service.updateConnector(this.resolveOrgId(req), id, body || {});
  }

  @Delete('connectors/:id')
  async deleteConnector(@Req() req: any, @Param('id') id: string) {
    return this.service.deleteConnector(this.resolveOrgId(req), id);
  }

  @Post('connectors/:id/test')
  async testConnector(@Req() req: any, @Param('id') id: string) {
    return this.service.testConnector(this.resolveOrgId(req), id);
  }

  @Get('connectors/:id/logs')
  async getLogs(@Req() req: any, @Param('id') id: string) {
    const data = await this.service.getConnectorLogs(this.resolveOrgId(req), id);
    return { data, total: data.length };
  }

  @Post('connectors/:id/sync')
  async runSync(
    @Req() req: any,
    @Param('id') id: string,
    @Query('orgId') orgId?: string,
    @Body() body?: { connectorId?: string },
  ) {
    return this.service.runSync(
      body?.connectorId || id,
      this.resolveOrgId(req, orgId),
    );
  }
}
