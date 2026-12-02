import {
  Body,
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Param,
  UseGuards,
  ParseUUIDPipe,
  Req,
  Query,
} from '@nestjs/common';
import { AdvancedAnalyticsService } from './service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { OrgScopeGuard } from '../guards/org-scope.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { Role } from '../auth/dto/login.dto';

const analyticsRoles = [
  Role.SUPER_ADMIN,
  Role.OWNER,
  Role.WORKSPACE_OWNER,
  Role.ORG_ADMIN,
  Role.PROCUREMENT_MANAGER,
  Role.APPROVER,
  Role.FINANCE_VIEWER,
  Role.VIEWER,
];

@Controller('api/v1/private/advanced-analytics')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class AdvancedAnalyticsController {
  constructor(private readonly analytics: AdvancedAnalyticsService) {}

  @Get('dashboards')
  @Roles(...analyticsRoles)
  async dashboards(@Req() req: any) {
    return this.analytics.listDashboards(req.user.organization_id);
  }

  @Post('dashboards')
  @Roles(...analyticsRoles)
  async createDashboard(@Req() req: any, @Body() body: any) {
    return this.analytics.createDashboard(req.user.organization_id, req.user.id, body);
  }

  @Get('dashboards/:id')
  @Roles(...analyticsRoles)
  async getDashboard(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.analytics.getDashboard(id, req.user.organization_id);
  }

  @Delete('dashboards/:id')
  @Roles(...analyticsRoles)
  async deleteDashboard(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    await this.analytics.deleteDashboard(id, req.user.organization_id);
    return { deleted: true };
  }

  @Get('reports')
  @Roles(...analyticsRoles)
  async reports(@Req() req: any) {
    return this.analytics.listReports(req.user.organization_id);
  }

  @Post('reports')
  @Roles(...analyticsRoles)
  async createReport(@Req() req: any, @Body() body: any) {
    return this.analytics.createReport(req.user.organization_id, req.user.id, body);
  }

  @Get('kpis')
  @Roles(...analyticsRoles)
  async kpis(@Req() req: any) {
    return this.analytics.listKpis(req.user.organization_id);
  }

  @Post('kpis')
  @Roles(...analyticsRoles)
  async upsertKpi(@Req() req: any, @Body() body: any) {
    return this.analytics.upsertKpi(req.user.organization_id, body);
  }
}
