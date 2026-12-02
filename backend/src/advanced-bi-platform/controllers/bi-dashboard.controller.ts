import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Patch,
  Body,
  Param,
  Query,
  Req,
  ParseUUIDPipe,
  HttpCode,
  HttpStatus,
  UseGuards,
} from '@nestjs/common';
import { BIDashboardService } from '../services/bi-dashboard.service';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { OrgScopeGuard } from '../../guards/org-scope.guard';
import { RolesGuard } from '../../auth/guards/roles.guard';
import { Roles } from '../../auth/decorators/roles.decorator';
import { Role } from '../../auth/dto/login.dto';

const biRoles = [
  Role.SUPER_ADMIN,
  Role.OWNER,
  Role.WORKSPACE_OWNER,
  Role.ORG_ADMIN,
  Role.ANALYST,
];

@Controller('api/v1/private/bi/dashboards')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class BIDashboardController {
  constructor(private readonly biService: BIDashboardService) {}

  // ============================================================
  // DASHBOARD ENDPOINTS
  // ============================================================

  @Post()
  @Roles(...biRoles)
  async createDashboard(
    @Req() req: any,
    @Body() body: any,
  ) {
    return this.biService.createDashboard(
      req.user.organization_id,
      req.user.id,
      body,
    );
  }

  @Get()
  @Roles(...biRoles)
  async listDashboards(
    @Req() req: any,
    @Query('status') status?: string,
    @Query('ownerId') ownerId?: string,
    @Query('tags') tags?: string,
    @Query('search') search?: string,
    @Query('limit') limit?: string,
    @Query('page') page?: string,
  ) {
    const tagList = tags ? tags.split(',') : undefined;
    return this.biService.listDashboards(req.user.organization_id, {
      status,
      ownerId,
      tags: tagList,
      search,
      limit: limit ? parseInt(limit, 10) : 25,
      page: page ? parseInt(page, 10) : 1,
    });
  }

  @Get(':id')
  @Roles(...biRoles)
  async getDashboard(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Query('includeWidgets') includeWidgets = 'true',
  ) {
    const dashboard = await this.biService.getDashboard(
      id,
      req.user.organization_id,
      includeWidgets === 'true',
    );
    if (!dashboard) {
      throw new HttpException('Dashboard not found', HttpStatus.NOT_FOUND);
    }

    // Increment view count
    await this.biService.incrementViewCount(id);

    return dashboard;
  }

  @Put(':id')
  @Roles(...biRoles)
  async updateDashboard(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    return this.biService.updateDashboard(
      id,
      req.user.organization_id,
      body,
    );
  }

  @Delete(':id')
  @Roles(...biRoles)
  async deleteDashboard(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    await this.biService.deleteDashboard(id, req.user.organization_id);
    return { deleted: true };
  }

  @Post(':id/publish')
  @Roles(...biRoles)
  async publishDashboard(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.biService.publishDashboard(id, req.user.organization_id);
  }

  @Post(':id/archive')
  @Roles(...biRoles)
  async archiveDashboard(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.biService.archiveDashboard(id, req.user.organization_id);
  }

  // ============================================================
  // WIDGET ENDPOINTS
  // ============================================================

  @Post(':dashboardId/widgets')
  @Roles(...biRoles)
  async createWidget(
    @Req() req: any,
    @Param('dashboardId', ParseUUIDPipe) dashboardId: string,
    @Body() body: any,
  ) {
    return this.biService.createWidget(
      dashboardId,
      req.user.organization_id,
      body,
    );
  }

  @Get(':dashboardId/widgets')
  @Roles(...biRoles)
  async listWidgets(
    @Param('dashboardId', ParseUUIDPipe) dashboardId: string,
  ) {
    return this.biService.listWidgets(dashboardId);
  }

  @Put(':dashboardId/widgets/:widgetId')
  @Roles(...biRoles)
  async updateWidget(
    @Req() req: any,
    @Param('dashboardId', ParseUUIDPipe) dashboardId: string,
    @Param('widgetId', ParseUUIDPipe) widgetId: string,
    @Body() body: any,
  ) {
    return this.biService.updateWidget(
      widgetId,
      dashboardId,
      req.user.organization_id,
      body,
    );
  }

  @Delete(':dashboardId/widgets/:widgetId')
  @Roles(...biRoles)
  async deleteWidget(
    @Param('widgetId', ParseUUIDPipe) widgetId: string,
  ) {
    await this.biService.deleteWidget(widgetId);
    return { deleted: true };
  }

  @Get(':dashboardId/widgets/:widgetId/execute')
  @Roles(...biRoles)
  async executeWidgetQuery(
    @Req() req: any,
    @Param('widgetId', ParseUUIDPipe) widgetId: string,
  ) {
    return this.biService.executeWidgetQuery(
      widgetId,
      req.user.organization_id,
    );
  }

  // ============================================================
  // DATA SOURCE ENDPOINTS
  // ============================================================

  @Post('data-sources')
  @Roles(...biRoles)
  async createDataSource(
    @Req() req: any,
    @Body() body: any,
  ) {
    return this.biService.createDataSource(
      req.user.organization_id,
      req.user.id,
      body,
    );
  }

  @Get('data-sources')
  @Roles(...biRoles)
  async listDataSources(@Req() req: any) {
    return this.biService.listDataSources(req.user.organization_id);
  }

  @Post('data-sources/:id/test')
  @Roles(...biRoles)
  async testDataSourceConnection(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.biService.testDataSourceConnection(
      id,
      req.user.organization_id,
    );
  }

  // ============================================================
  // REPORT ENDPOINTS
  // ============================================================

  @Post('reports')
  @Roles(...biRoles)
  async createReport(
    @Req() req: any,
    @Body() body: any,
  ) {
    return this.biService.createReport(
      req.user.organization_id,
      req.user.id,
      body,
    );
  }

  @Get('reports')
  @Roles(...biRoles)
  async listReports(@Req() req: any) {
    return this.biService.listReports(req.user.organization_id);
  }

  @Post('reports/:id/execute')
  @Roles(...biRoles)
  async executeReport(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.biService.executeReport(id);
  }

  // ============================================================
  // ALERT ENDPOINTS
  // ============================================================

  @Post('alerts')
  @Roles(...biRoles)
  async createAlert(
    @Req() req: any,
    @Body() body: any,
  ) {
    return this.biService.createAlert(req.user.organization_id, body);
  }

  @Get('alerts')
  @Roles(...biRoles)
  async listAlerts(@Req() req: any) {
    return this.biService.listAlerts(req.user.organization_id);
  }

  @Post('alerts/check')
  @Roles(...biRoles)
  async checkAlerts(
    @Query('dashboardId') dashboardId: string,
  ) {
    return this.biService.checkAlerts(dashboardId);
  }

  // ============================================================
  // ANALYTICS ENDPOINTS
  // ============================================================

  @Get('analytics')
  @Roles(...biRoles)
  async getAnalytics(
    @Req() req: any,
    @Query('days') days?: string,
  ) {
    return this.biService.getDashboardAnalytics(
      req.user.organization_id,
      days ? parseInt(days, 10) : 30,
    );
  }
}

// Import HttpException for controller
import { HttpException } from '@nestjs/common';