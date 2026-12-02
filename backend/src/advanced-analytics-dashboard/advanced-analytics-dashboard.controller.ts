import {
  Controller,
  Get,
  Post,
  Put,
  Patch,
  Delete,
  Body,
  Param,
  Query,
  Req,
  UseGuards,
  ParseUUIDPipe,
} from '@nestjs/common';
import { AdvancedAnalyticsDashboardService } from './advanced-analytics-dashboard.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { OrgScopeGuard } from '../guards/org-scope.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { Role } from '../auth/dto/login.dto';
import { parseBoundedInt, parsePagination } from '../utils/validation.util';

const READ_ROLES = [
  Role.OWNER,
  Role.WORKSPACE_OWNER,
  Role.SUPER_ADMIN,
  Role.ORG_ADMIN,
  Role.PROCUREMENT_MANAGER,
  Role.APPROVER,
  Role.FINANCE_VIEWER,
  Role.VIEWER,
  Role.PLANNER,
];

const WRITE_ROLES = [
  Role.OWNER,
  Role.WORKSPACE_OWNER,
  Role.SUPER_ADMIN,
  Role.ORG_ADMIN,
  Role.PROCUREMENT_MANAGER,
  Role.PLANNER,
];

@Controller('api/v1/private/analytics-dashboard')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class AdvancedAnalyticsDashboardController {
  constructor(
    private readonly dashboardService: AdvancedAnalyticsDashboardService,
  ) {}

  // ============================================================
  // Dashboard Templates
  // ============================================================

  @Get('templates')
  @Roles(...READ_ROLES)
  listTemplates(@Req() req: any) {
    return this.dashboardService.listTemplates(req.user.organization_id);
  }

  @Post('templates')
  @Roles(...WRITE_ROLES)
  createTemplate(@Req() req: any, @Body() body: any) {
    return this.dashboardService.createTemplate(req.user, body);
  }

  @Get('templates/:id')
  @Roles(...READ_ROLES)
  getTemplate(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.dashboardService.getTemplate(req.user.organization_id, id);
  }

  @Put('templates/:id')
  @Roles(...WRITE_ROLES)
  updateTemplate(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    return this.dashboardService.updateTemplate(req.user, id, body);
  }

  @Delete('templates/:id')
  @Roles(...WRITE_ROLES)
  async deleteTemplate(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    await this.dashboardService.deleteTemplate(req.user.organization_id, id);
    return { deleted: true };
  }

  @Post('templates/:id/duplicate')
  @Roles(...WRITE_ROLES)
  duplicateTemplate(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.dashboardService.duplicateTemplate(req.user, id);
  }

  // ============================================================
  // Custom Dashboards
  // ============================================================

  @Get('dashboards')
  @Roles(...READ_ROLES)
  listDashboards(
    @Req() req: any,
    @Query('template_id') template_id?: string,
    @Query('favorite') favorite?: string,
  ) {
    return this.dashboardService.listDashboards(req.user.organization_id, {
      template_id,
      favorite: favorite === 'true',
    });
  }

  @Post('dashboards')
  @Roles(...WRITE_ROLES)
  createDashboard(@Req() req: any, @Body() body: any) {
    return this.dashboardService.createDashboard(req.user, body);
  }

  @Get('dashboards/:id')
  @Roles(...READ_ROLES)
  getDashboard(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.dashboardService.getDashboard(req.user.organization_id, id);
  }

  @Put('dashboards/:id')
  @Roles(...WRITE_ROLES)
  updateDashboard(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    return this.dashboardService.updateDashboard(req.user, id, body);
  }

  @Delete('dashboards/:id')
  @Roles(...WRITE_ROLES)
  async deleteDashboard(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    await this.dashboardService.deleteDashboard(req.user.organization_id, id);
    return { deleted: true };
  }

  @Post('dashboards/:id/duplicate')
  @Roles(...WRITE_ROLES)
  duplicateDashboard(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.dashboardService.duplicateDashboard(req.user, id);
  }

  // ============================================================
  // Widget Management
  // ============================================================

  @Post('widgets')
  @Roles(...WRITE_ROLES)
  createWidget(@Req() req: any, @Body() body: any) {
    return this.dashboardService.createWidget(req.user, body);
  }

  @Get('widgets/:id')
  @Roles(...READ_ROLES)
  getWidget(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.dashboardService.getWidget(req.user.organization_id, id);
  }

  @Put('widgets/:id')
  @Roles(...WRITE_ROLES)
  updateWidget(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    return this.dashboardService.updateWidget(req.user, id, body);
  }

  @Delete('widgets/:id')
  @Roles(...WRITE_ROLES)
  async deleteWidget(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    await this.dashboardService.deleteWidget(req.user.organization_id, id);
    return { deleted: true };
  }

  @Patch('widgets/:id/position')
  @Roles(...WRITE_ROLES)
  updateWidgetPosition(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { position: { x: number; y: number }; dashboard_id: string },
  ) {
    return this.dashboardService.updateWidgetPosition(req.user, id, body);
  }

  // ============================================================
  // Data Sources & Connections
  // ============================================================

  @Get('data-sources')
  @Roles(...READ_ROLES)
  listDataSources(@Req() req: any) {
    return this.dashboardService.listDataSources(req.user.organization_id);
  }

  @Post('data-sources')
  @Roles(...WRITE_ROLES)
  createDataSource(@Req() req: any, @Body() body: any) {
    return this.dashboardService.createDataSource(req.user, body);
  }

  @Get('data-sources/:id')
  @Roles(...READ_ROLES)
  getDataSource(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.dashboardService.getDataSource(req.user.organization_id, id);
  }

  @Put('data-sources/:id')
  @Roles(...WRITE_ROLES)
  updateDataSource(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    return this.dashboardService.updateDataSource(req.user, id, body);
  }

  @Delete('data-sources/:id')
  @Roles(...WRITE_ROLES)
  async deleteDataSource(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    await this.dashboardService.deleteDataSource(req.user.organization_id, id);
    return { deleted: true };
  }

  @Post('data-sources/:id/test-connection')
  @Roles(...WRITE_ROLES)
  testConnection(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.dashboardService.testDataSourceConnection(req.user.organization_id, id);
  }

  // ============================================================
  // Scheduled Reports
  // ============================================================

  @Get('scheduled-reports')
  @Roles(...READ_ROLES)
  listScheduledReports(@Req() req: any) {
    return this.dashboardService.listScheduledReports(req.user.organization_id);
  }

  @Post('scheduled-reports')
  @Roles(...WRITE_ROLES)
  createScheduledReport(@Req() req: any, @Body() body: any) {
    return this.dashboardService.createScheduledReport(req.user, body);
  }

  @Get('scheduled-reports/:id')
  @Roles(...READ_ROLES)
  getScheduledReport(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.dashboardService.getScheduledReport(req.user.organization_id, id);
  }

  @Patch('scheduled-reports/:id/status')
  @Roles(...WRITE_ROLES)
  updateScheduledReportStatus(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { status: 'active' | 'paused' | 'draft' },
  ) {
    return this.dashboardService.updateScheduledReportStatus(req.user, id, body);
  }

  @Delete('scheduled-reports/:id')
  @Roles(...WRITE_ROLES)
  async deleteScheduledReport(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    await this.dashboardService.deleteScheduledReport(req.user.organization_id, id);
    return { deleted: true };
  }

  @Post('scheduled-reports/:id/run-now')
  @Roles(...WRITE_ROLES)
  runScheduledReportNow(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.dashboardService.runScheduledReportNow(req.user.organization_id, id);
  }

  // ============================================================
  // Alerts & Notifications
  // ============================================================

  @Get('alerts')
  @Roles(...READ_ROLES)
  listAlerts(
    @Req() req: any,
    @Query('status') status?: string,
    @Query('severity') severity?: string,
    @Query('limit') limit?: string,
  ) {
    return this.dashboardService.listAlerts(req.user.organization_id, {
      status,
      severity,
      limit: parseBoundedInt(limit, 50, 1, 100),
    });
  }

  @Post('alerts')
  @Roles(...WRITE_ROLES)
  createAlert(@Req() req: any, @Body() body: any) {
    return this.dashboardService.createAlert(req.user, body);
  }

  @Get('alerts/:id')
  @Roles(...READ_ROLES)
  getAlert(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.dashboardService.getAlert(req.user.organization_id, id);
  }

  @Patch('alerts/:id/acknowledge')
  @Roles(...READ_ROLES)
  acknowledgeAlert(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { notes?: string },
  ) {
    return this.dashboardService.acknowledgeAlert(req.user.organization_id, id, body);
  }

  @Patch('alerts/:id/resolve')
  @Roles(...WRITE_ROLES)
  resolveAlert(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { resolution_notes?: string },
  ) {
    return this.dashboardService.resolveAlert(req.user.organization_id, id, body);
  }

  // ============================================================
  // Analytics Snapshots
  // ============================================================

  @Post('snapshots')
  @Roles(...WRITE_ROLES)
  createSnapshot(@Req() req: any, @Body() body: any) {
    return this.dashboardService.createSnapshot(req.user, body);
  }

  @Get('snapshots')
  @Roles(...READ_ROLES)
  listSnapshots(
    @Req() req: any,
    @Query('dashboard_id') dashboard_id?: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ) {
    return this.dashboardService.listSnapshots(req.user.organization_id, {
      dashboard_id,
      from,
      to,
    });
  }

  @Get('snapshots/:id')
  @Roles(...READ_ROLES)
  getSnapshot(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.dashboardService.getSnapshot(req.user.organization_id, id);
  }

  @Delete('snapshots/:id')
  @Roles(...WRITE_ROLES)
  async deleteSnapshot(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    await this.dashboardService.deleteSnapshot(req.user.organization_id, id);
    return { deleted: true };
  }

  // ============================================================
  // Sharing & Collaboration
  // ============================================================

  @Post('dashboards/:id/share')
  @Roles(...WRITE_ROLES)
  shareDashboard(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { user_id: string; permission: 'view' | 'edit' | 'admin' },
  ) {
    return this.dashboardService.shareDashboard(req.user, id, body);
  }

  @Delete('dashboards/:id/share/:userId')
  @Roles(...WRITE_ROLES)
  unshareDashboard(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('userId', ParseUUIDPipe) userId: string,
  ) {
    return this.dashboardService.unshareDashboard(req.user.organization_id, id, userId);
  }

  @Get('dashboards/:id/shared-with')
  @Roles(...READ_ROLES)
  listSharedUsers(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.dashboardService.listSharedUsers(req.user.organization_id, id);
  }
}
