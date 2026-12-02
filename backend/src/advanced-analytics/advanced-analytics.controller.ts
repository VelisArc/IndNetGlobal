import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Body,
  Param,
  Req,
  UseGuards,
  ParseUUIDPipe,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { Role } from '../auth/dto/login.dto';
import { OrgScopeGuard } from '../guards/org-scope.guard';
import { AdvancedAnalyticsService } from './advanced-analytics.service';

const WRITE_ROLES = [
  Role.OWNER,
  Role.WORKSPACE_OWNER,
  Role.SUPER_ADMIN,
  Role.ORG_ADMIN,
  Role.PLATFORM_FINANCE,
  Role.PLATFORM_OPERATIONS,
];

const READ_ROLES = [...WRITE_ROLES, Role.VIEWER];

@Controller('api/v1/private/analytics')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class AdvancedAnalyticsController {
  constructor(private readonly analyticsService: AdvancedAnalyticsService) {}

  // ---------------------------------------------------------------- dashboards

  @Get('dashboards')
  @Roles(...READ_ROLES)
  listDashboards(@Req() req: any) {
    return this.analyticsService.listDashboards(req.user.organization_id);
  }

  @Get('dashboards/:id')
  @Roles(...READ_ROLES)
  getDashboard(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.analyticsService.getDashboard(req.user.organization_id, id);
  }

  @Post('dashboards')
  @Roles(...WRITE_ROLES)
  createDashboard(@Req() req: any, @Body() body: any) {
    return this.analyticsService.createDashboard(req.user, body);
  }

  @Patch('dashboards/:id')
  @Roles(...WRITE_ROLES)
  updateDashboard(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    return this.analyticsService.updateDashboard(req.user, id, body);
  }

  @Delete('dashboards/:id')
  @Roles(...WRITE_ROLES)
  deleteDashboard(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.analyticsService.deleteDashboard(req.user, id);
  }

  // ---------------------------------------------------------------- reports

  @Get('reports')
  @Roles(...READ_ROLES)
  listReports(@Req() req: any) {
    return this.analyticsService.listReports(req.user.organization_id);
  }

  @Post('reports')
  @Roles(...WRITE_ROLES)
  createReport(@Req() req: any, @Body() body: any) {
    return this.analyticsService.createReport(req.user, body);
  }

  @Post('reports/:id/generate')
  @Roles(...WRITE_ROLES)
  generateReport(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.analyticsService.generateReport(req.user, id);
  }

  // ---------------------------------------------------------------- KPIs

  @Get('kpis')
  @Roles(...READ_ROLES)
  listKpis(@Req() req: any) {
    return this.analyticsService.listKpis(req.user.organization_id);
  }

  @Post('kpis')
  @Roles(...WRITE_ROLES)
  recordKpi(@Req() req: any, @Body() body: any) {
    return this.analyticsService.recordKpi(req.user, body);
  }

  // ---------------------------------------------------------------- summary

  @Get('summary')
  @Roles(...READ_ROLES)
  getSummary(@Req() req: any) {
    return this.analyticsService.getAnalyticsSummary(req.user.organization_id);
  }
}
